'use client';

import { useMemo, useState } from 'react';
import { ArrowLeft, Printer, Loader2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { getLocalSessions, type SavedSession } from '@/lib/sessions';
import { guestGalleryUrl } from '@/lib/routes';
import { printPicture } from '@/lib/hardware/daemon-client';
import { makeBypassEntry } from '@/lib/booth/bypass';
import { rupiah } from '@/lib/booth/pricing';
import { logBypass, logTransaction, type LocalPairing } from '@/lib/booth/repo';
import { failedPrints, latePrices, printFailureText, recordLatePrice, recordPrint } from '@/lib/booth/sessionNotes';
import type { BoothConfig } from '@/lib/booth/settings';
import type { StaffMember } from '@/lib/booth/staff';
import { makeLatePrice, makeReprint } from '@/lib/booth/transaction';
import { StaffPinPad } from './StaffAccess';
import { StaffPrice } from './StaffPrice';

const MAX_REPRINTS = 10;

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const galleryUrl = (s: SavedSession) => s.guestDownloadUrl || guestGalleryUrl(s.id, s.compositeUrl);
/** An event session. A Bypass is not free: its payment was skipped. */
const wasFree = ({ payment }: SavedSession) => payment.method === 'cash_bypass' && payment.status === 'settled';

interface StaffSessionsProps {
  pairing: LocalPairing;
  config: BoothConfig;
  staff?: StaffMember[];
  reloadStaff: () => Promise<StaffMember[] | null>;
  onBack: () => void;
}

/** What is done with the open session: a Reprint, or a price for one that was free. */
type Step = null | 'reprint' | 'qris' | 'cash' | 'bypass' | 'printing' | 'price';

const panelBtn = 'h-[64px] rounded text-[20px] font-semibold cursor-pointer flex items-center justify-center gap-3';
const mainBtn = `${panelBtn} bg-accent hover:bg-accent-press text-white disabled:opacity-60`;
const sideBtn = `${panelBtn} bg-stage-2 border border-stage-line hover:bg-stage-3`;

/** Today's sessions on this booth, with the guest QR, Reprints and prices typed later. */
export function StaffSessions({ pairing, config, staff, reloadStaff, onBack }: StaffSessionsProps) {
  const sessions = useMemo(() => {
    const from = startOfToday();
    return Object.values(getLocalSessions())
      .filter((s) => s.createdAt >= from)
      .sort((a, b) => b.createdAt - a.createdAt);
  }, []);
  const [open, setOpen] = useState<SavedSession | null>(null);
  const [step, setStep] = useState<Step>(null);
  const [prints, setPrints] = useState(1);
  const [msg, setMsg] = useState('');
  const [failed, setFailed] = useState(failedPrints);
  const [late, setLate] = useState(latePrices);

  const typed = config.priceFrom === 'staff';
  const total = typed ? 0 : prints * config.extraPrintPrice;
  /** What a User took for this session, at its start or later. */
  const cash = (s: SavedSession) => late[s.id] ?? (s.payment.method === 'cash' ? s.payment.amount : 0);

  const print = async (s: SavedSession, copies: number) => {
    setStep('printing');
    const res = await printPicture({ daemonUrl: config.daemonUrl, printer: config.printerName, image: s.compositeUrl, copies });
    // A paid Reprint that fails is owed to the guest too.
    recordPrint(s.id, res.ok, copies);
    setFailed(failedPrints());
    setMsg(res.ok ? 'Printing' : printFailureText(res.reason));
    setStep(null);
  };

  const reprint = (s: SavedSession) => {
    setMsg('');
    // A failed print owes the guest everything they bought, extra prints included.
    if (s.id in failed) return void print(s, failed[s.id] || s.prints || config.printCopies);
    setPrints(config.printCopies);
    setStep('reprint');
  };

  const close = () => {
    setOpen(null);
    setStep(null);
    setMsg('');
  };

  if (open && step === 'bypass') {
    const bypass = (who: StaffMember | null) => {
      void logBypass(makeBypassEntry(pairing, 'reprint', total, { sessionId: open.id, by: who?.userId }));
      void print(open, prints);
    };
    return <StaffPinPad pin={config.pin} staff={staff} reloadStaff={reloadStaff} onSuccess={bypass} onCancel={() => setStep('reprint')} />;
  }

  if (open && step === 'cash') {
    const paid = (amount: number, who: StaffMember | null) => {
      void logTransaction(makeReprint(pairing, { sessionId: open.id, prints, amount }, { staffId: who?.userId }));
      void print(open, prints);
    };
    return <StaffPrice action="print" pin={config.pin} staff={staff} reloadStaff={reloadStaff} onPaid={paid} onCancel={() => setStep('reprint')} />;
  }

  if (open && step === 'price') {
    const paid = (amount: number, who: StaffMember | null) => {
      void logTransaction(makeLatePrice(pairing, { sessionId: open.id, prints: open.prints ?? 0, amount }, { staffId: who?.userId }));
      recordLatePrice(open.id, amount);
      setLate(latePrices());
      setStep(null);
    };
    return <StaffPrice action="save" pin={config.pin} staff={staff} reloadStaff={reloadStaff} onPaid={paid} onCancel={() => setStep(null)} />;
  }

  return (
    <div className="fixed inset-0 z-[100] bg-stage text-stage-ink font-display flex flex-col select-none">
      <div className="flex items-center gap-4 p-6 border-b border-stage-line">
        <button type="button" onClick={open ? close : onBack} aria-label="Back" className="w-12 h-12 rounded border border-stage-line flex items-center justify-center cursor-pointer hover:bg-stage-2">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h2 className="text-[28px] font-semibold">{open ? time(open.createdAt) : 'Today'}</h2>
        {!open && <span className="text-stage-muted text-[18px]">{sessions.length}</span>}
      </div>

      {open ? (
        <div className="flex-1 overflow-y-auto p-6 flex flex-col md:flex-row gap-8 items-center md:items-start justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={open.compositeUrl} alt="" className="max-h-[70vh] w-auto rounded border border-stage-line bg-stage-3" />
          <div className="w-full max-w-sm grid gap-4">
            {step === 'qris' ? (
              <>
                <div className="bg-white p-5 rounded mx-auto">
                  <QRCodeSVG value={`QRIS|${pairing.boothId}|${open.id}|${total}`} size={220} level="M" />
                </div>
                <p className="text-center text-[24px] font-semibold tabular-nums">{rupiah(total)}</p>
                <button
                  type="button"
                  onClick={() => {
                    void logTransaction(makeReprint(pairing, { sessionId: open.id, prints, amount: total }));
                    void print(open, prints);
                  }}
                  className={mainBtn}
                >
                  Paid
                </button>
                <button type="button" onClick={() => setStep('reprint')} className={sideBtn}>
                  Cancel
                </button>
              </>
            ) : step === 'reprint' ? (
              <>
                <div className="flex items-center gap-4 text-[20px]">
                  <span className="mr-auto">Prints</span>
                  <button type="button" aria-label="One less" disabled={prints <= 1} onClick={() => setPrints(prints - 1)} className="w-12 h-12 rounded border border-stage-line text-[24px] cursor-pointer hover:bg-stage-2 disabled:opacity-40">
                    −
                  </button>
                  <span className="w-8 text-center text-[22px] font-medium tabular-nums">{prints}</span>
                  <button type="button" aria-label="One more" disabled={prints >= MAX_REPRINTS} onClick={() => setPrints(prints + 1)} className="w-12 h-12 rounded border border-stage-line text-[24px] cursor-pointer hover:bg-stage-2 disabled:opacity-40">
                    +
                  </button>
                </div>
                {(typed || total > 0) && (
                  <button type="button" onClick={() => setStep(typed ? 'cash' : 'qris')} className={mainBtn}>
                    {typed ? 'Enter price' : `QRIS · ${rupiah(total)}`}
                  </button>
                )}
                <button type="button" onClick={() => setStep('bypass')} className={sideBtn}>
                  Free, staff PIN
                </button>
                <button type="button" onClick={() => setStep(null)} className={`${panelBtn} bg-transparent text-stage-muted`}>
                  Cancel
                </button>
              </>
            ) : (
              <>
                <div className="bg-white p-5 rounded mx-auto">
                  <QRCodeSVG value={galleryUrl(open)} size={220} level="M" />
                </div>
                <button type="button" onClick={() => reprint(open)} disabled={step === 'printing'} className={mainBtn}>
                  {step === 'printing' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Printer className="w-5 h-5" />}
                  {open.id in failed ? 'Print again, free' : 'Reprint'}
                </button>
                {cash(open) > 0 ? (
                  <p className="text-center text-[20px] tabular-nums">{rupiah(cash(open))}</p>
                ) : (
                  wasFree(open) && (
                    <button type="button" onClick={() => setStep('price')} disabled={step === 'printing'} className={sideBtn}>
                      Enter price
                    </button>
                  )
                )}
                {msg && <p className="text-center text-stage-muted text-[16px]">{msg}</p>}
              </>
            )}
          </div>
        </div>
      ) : sessions.length === 0 ? (
        <p className="m-auto text-stage-muted text-[20px]">No sessions yet</p>
      ) : (
        <ul className="flex-1 overflow-y-auto p-6 grid grid-cols-2 md:grid-cols-4 gap-4 content-start">
          {sessions.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => setOpen(s)} className="w-full rounded border border-stage-line bg-stage-2 overflow-hidden cursor-pointer hover:border-stage-muted text-left">
                {s.compositeUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.compositeUrl} alt="" className="w-full aspect-[2/3] object-cover bg-stage-3" />
                ) : (
                  <div className="w-full aspect-[2/3] bg-stage-3" />
                )}
                <div className="px-3 py-2 text-[16px] text-stage-muted flex flex-wrap justify-between gap-x-2">
                  {time(s.createdAt)}
                  {cash(s) > 0 && <span className="tabular-nums">{rupiah(cash(s))}</span>}
                  {s.id in failed && <span className="text-stage-ink font-medium">Not printed</span>}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
