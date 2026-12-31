'use client';

import { useMemo, useState } from 'react';
import { Loader2, Minus, Plus, Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { PushButton, Screen } from '@/components/ui/kiosk';
import type { SavedSession } from '@/lib/sessionRecord';
import { todaysSessions } from '@/lib/sessions';
import { guestGalleryUrl } from '@/lib/routes';
import { printPicture } from '@/lib/hardware/daemon-client';
import { makeBypassEntry } from '@/lib/booth/bypass';
import { rupiah } from '@/lib/booth/pricing';
import { MAX_EXTRA_PRINTS } from '@/lib/booth/purchase';
import { printOwed, tellPickups } from '@/lib/booth/pickupRepo';
import { logBypass, logTransaction, type LocalPairing } from '@/lib/booth/repo';
import { addSheets, failedPrints, latePrices, printFailureText, recordJob, recordLatePrice, recordPrint } from '@/lib/booth/sessionNotes';
import type { BoothConfig } from '@/lib/booth/settings';
import type { StaffMember } from '@/lib/booth/staff';
import { makeLatePrice, makeReprint } from '@/lib/booth/transaction';
import { StaffPinPad } from './StaffAccess';
import { StaffPrice } from './StaffPrice';

const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const galleryUrl = (s: SavedSession) => s.guestDownloadUrl || guestGalleryUrl(s.id);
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

const round = 'w-14 h-14 rounded-2xl bg-stage-3 grid place-items-center cursor-pointer disabled:opacity-40 disabled:cursor-default';

function Code({ value }: { value: string }) {
  return (
    <div className="p-6 rounded-3xl bg-white">
      <QRCodeSVG value={value} level="M" className="w-full h-auto aspect-square" />
    </div>
  );
}

/** Today's sessions on this booth, with the guest QR, Reprints and prices typed later. */
export function StaffSessions({ pairing, config, staff, reloadStaff, onBack }: StaffSessionsProps) {
  const sessions = useMemo(() => todaysSessions(), []);
  const [open, setOpen] = useState<SavedSession | null>(null);
  const [step, setStep] = useState<Step>(null);
  const [prints, setPrints] = useState(1);
  const [msg, setMsg] = useState('');
  const [failed, setFailed] = useState(failedPrints);
  const [late, setLate] = useState(latePrices);

  const typed = config.priceFrom === 'staff';
  const total = typed ? 0 : prints * config.extraPrintPrice;
  /** What the guest paid for this session, at its start or later. */
  const paidFor = (s: SavedSession) => late[s.id] ?? (s.payment.method === 'cash_bypass' ? 0 : s.payment.amount);

  const done = (msg: string) => {
    setFailed(failedPrints());
    setMsg(msg);
    setStep(null);
  };

  const print = async (s: SavedSession, copies: number) => {
    setStep('printing');
    const res = await printPicture({ daemonUrl: config.daemonUrl, printer: config.printerName, image: s.compositeUrl, copies });
    // A paid Reprint that fails is owed to the guest too.
    recordPrint(s.id, res.ok, copies);
    if (res.ok) {
      recordJob(res.jobId, s.id, copies);
      addSheets(pairing.boothId, res.sheets);
    }
    tellPickups(pairing, config);
    done(res.ok ? 'Printing' : printFailureText(res.reason));
  };

  /** The guest may have collected it on another photobooth by now. */
  const printFailed = async (s: SavedSession, prints: number) => {
    setStep('printing');
    const res = await printOwed(pairing, config, { id: s.id, prints, strip: s.compositeUrl });
    done(res.ok ? 'Printing' : res.reason === 'used' ? 'Already collected on another photobooth' : res.reason === 'offline' ? 'Offline' : printFailureText(res.reason));
  };

  const reprint = (s: SavedSession) => {
    setMsg('');
    // A failed print owes the guest everything they bought, extra prints included.
    if (s.id in failed) return void printFailed(s, failed[s.id] || s.prints || config.printCopies);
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

  const panel = open && (
    <div className="h-full grid gap-10 landscape:grid-rows-1 landscape:grid-cols-[minmax(0,1fr)_24rem] portrait:grid-rows-[minmax(0,1fr)_auto]">
      <div className="min-h-0 grid place-items-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={open.compositeUrl} alt="" className="max-w-full max-h-full min-h-0 bg-stage-3" />
      </div>
      <div className="self-center w-full portrait:max-w-[24rem] justify-self-center grid gap-4">
        {step === 'qris' ? (
          <>
            <Code value={`QRIS|${pairing.boothId}|${open.id}|${total}`} />
            <p className="poster text-center text-[2.75rem] tabular-nums">{rupiah(total)}</p>
            <PushButton
              tone="main"
              onClick={() => {
                void logTransaction(makeReprint(pairing, { sessionId: open.id, prints, amount: total }));
                void print(open, prints);
              }}
            >
              Paid
            </PushButton>
            <PushButton onClick={() => setStep('reprint')}>Cancel</PushButton>
          </>
        ) : step === 'reprint' ? (
          <>
            <div className="mb-2 flex items-center gap-4 text-[1.6rem] font-semibold">
              <span className="mr-auto">Prints</span>
              <button type="button" aria-label="One less" disabled={prints <= 1} onClick={() => setPrints(prints - 1)} className={round}>
                <Minus className="w-7 h-7" />
              </button>
              <span className="poster w-12 text-center text-[2.25rem] tabular-nums">{prints}</span>
              <button type="button" aria-label="One more" disabled={prints >= MAX_EXTRA_PRINTS} onClick={() => setPrints(prints + 1)} className={round}>
                <Plus className="w-7 h-7" />
              </button>
            </div>
            {(typed || total > 0) && (
              <PushButton tone="main" onClick={() => setStep(typed ? 'cash' : 'qris')}>
                {typed ? 'Enter price' : `QRIS · ${rupiah(total)}`}
              </PushButton>
            )}
            <PushButton onClick={() => setStep('bypass')}>Free, staff PIN</PushButton>
            <PushButton onClick={() => setStep(null)}>Cancel</PushButton>
          </>
        ) : (
          <>
            <Code value={galleryUrl(open)} />
            <PushButton tone="main" onClick={() => reprint(open)} disabled={step === 'printing'}>
              {step === 'printing' ? <Loader2 className="w-7 h-7 animate-spin" /> : <Printer className="w-7 h-7" />}
              {open.id in failed ? 'Print again, free' : 'Reprint'}
            </PushButton>
            {paidFor(open) > 0 ? (
              <p className="poster text-center text-[2.25rem] tabular-nums">{rupiah(paidFor(open))}</p>
            ) : (
              wasFree(open) && (
                <PushButton onClick={() => setStep('price')} disabled={step === 'printing'}>
                  Enter price
                </PushButton>
              )
            )}
            {msg && (
              <p role="status" className="text-center text-[1.4rem]">
                {msg}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="absolute inset-0 z-[100]">
      <Screen title={open ? time(open.createdAt) : 'Today'} tools={!open && sessions.length > 0 && <span className="text-[1.75rem] text-stage-muted tabular-nums">{sessions.length}</span>} back={<PushButton onClick={open ? close : onBack}>Back</PushButton>}>
        {panel ??
          (sessions.length === 0 ? (
            <p className="h-full grid place-items-center text-[1.75rem] text-stage-muted">No sessions yet</p>
          ) : (
            <ul className="h-full overflow-y-auto grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-5 content-start">
              {sessions.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => setOpen(s)} className="w-full p-3 rounded-3xl bg-stage-2 cursor-pointer text-left">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {s.compositeUrl ? <img src={s.compositeUrl} alt="" className="w-full h-[17rem] object-contain" /> : <span className="block w-full h-[17rem] rounded-2xl bg-stage-3" />}
                    <span className="px-1 pt-3 pb-1 text-[1.3rem] font-semibold flex flex-wrap justify-between gap-x-3 tabular-nums">
                      {time(s.createdAt)}
                      {paidFor(s) > 0 && <span className="font-normal">{rupiah(paidFor(s))}</span>}
                      {s.id in failed && <span className="px-2 rounded-lg bg-negative text-white">Not printed</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ))}
      </Screen>
    </div>
  );
}
