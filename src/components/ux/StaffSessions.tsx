'use client';

import type { StaffMember } from '@/lib/booth/staff';
import { useMemo, useState } from 'react';
import { ArrowLeft, Printer, Loader2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { getLocalSessions, type SavedSession } from '@/lib/sessions';
import { guestGalleryUrl } from '@/lib/routes';
import { printPicture } from '@/lib/hardware/daemon-client';
import { failedPrints, printFailureText, recordPrint } from '@/lib/booth/failedPrints';
import { logBypass, logTransaction, type LocalPairing } from '@/lib/booth/repo';
import { makeBypassEntry } from '@/lib/booth/bypass';
import { makeReprint } from '@/lib/booth/transaction';
import { StaffPinPad } from './StaffAccess';

const REPRINT_PRICE = 10000;

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

const rupiah = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;
const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const galleryUrl = (s: SavedSession) => s.guestDownloadUrl || guestGalleryUrl(s.id, s.compositeUrl);

interface StaffSessionsProps {
  pairing: LocalPairing;
  pin: string;
  staff?: StaffMember[];
  reloadStaff: () => Promise<StaffMember[] | null>;
  copies: number;
  daemonUrl: string;
  printer: string;
  onBack: () => void;
}

type Reprint = null | 'choose' | 'qris' | 'pin' | 'printing' | 'done';

const panelBtn = 'h-[64px] rounded text-[20px] font-semibold cursor-pointer flex items-center justify-center gap-3';

/** Today's sessions on this booth with the guest QR and reprint. */
export function StaffSessions({ pairing, pin, staff, reloadStaff, copies, daemonUrl, printer, onBack }: StaffSessionsProps) {
  const sessions = useMemo(() => {
    const from = startOfToday();
    return Object.values(getLocalSessions())
      .filter((s) => s.createdAt >= from)
      .sort((a, b) => b.createdAt - a.createdAt);
  }, []);
  const [open, setOpen] = useState<SavedSession | null>(null);
  const [reprint, setReprint] = useState<Reprint>(null);
  const [msg, setMsg] = useState('');
  const [failed, setFailed] = useState(failedPrints);

  const print = async (s: SavedSession) => {
    setReprint('printing');
    // A failed print owes the guest everything they bought, extra prints included.
    const owed = failed.includes(s.id) ? s.prints || copies : copies;
    const res = await printPicture({ daemonUrl, printer, image: s.compositeUrl, copies: owed });
    // A paid Reprint that fails is owed to the guest too.
    recordPrint(s.id, res.ok);
    setFailed(failedPrints());
    setMsg(res.ok ? 'Printing' : printFailureText(res.reason));
    setReprint('done');
  };

  const close = () => {
    setOpen(null);
    setReprint(null);
    setMsg('');
  };

  if (open && reprint === 'pin') {
    const bypass = (who: StaffMember | null) => {
      void logBypass(makeBypassEntry(pairing, 'reprint', REPRINT_PRICE, { sessionId: open.id, by: who?.userId }));
      void print(open);
    };
    return <StaffPinPad pin={pin} staff={staff} reloadStaff={reloadStaff} onSuccess={bypass} onCancel={() => setReprint('choose')} />;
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
            {reprint === 'qris' ? (
              <>
                <div className="bg-white p-5 rounded mx-auto">
                  <QRCodeSVG value={`QRIS|${pairing.boothId}|${open.id}|${REPRINT_PRICE}`} size={220} level="M" />
                </div>
                <p className="text-center text-[24px] font-semibold">{rupiah(REPRINT_PRICE)}</p>
                <button
                  type="button"
                  onClick={() => {
                    void logTransaction(makeReprint(pairing, open.id, copies, REPRINT_PRICE));
                    void print(open);
                  }}
                  className={`${panelBtn} bg-accent hover:bg-accent-press text-white`}
                >
                  Paid
                </button>
                <button type="button" onClick={() => setReprint('choose')} className={`${panelBtn} bg-stage-2 border border-stage-line`}>
                  Cancel
                </button>
              </>
            ) : reprint === 'choose' ? (
              <>
                <button type="button" onClick={() => setReprint('qris')} className={`${panelBtn} bg-accent hover:bg-accent-press text-white`}>
                  QRIS · {rupiah(REPRINT_PRICE)}
                </button>
                <button type="button" onClick={() => setReprint('pin')} className={`${panelBtn} bg-stage-2 border border-stage-line hover:bg-stage-3`}>
                  Staff PIN
                </button>
                <button type="button" onClick={() => setReprint(null)} className={`${panelBtn} bg-transparent text-stage-muted`}>
                  Cancel
                </button>
              </>
            ) : (
              <>
                <div className="bg-white p-5 rounded mx-auto">
                  <QRCodeSVG value={galleryUrl(open)} size={220} level="M" />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMsg('');
                    if (failed.includes(open.id)) void print(open);
                    else setReprint('choose');
                  }}
                  disabled={reprint === 'printing'}
                  className={`${panelBtn} bg-accent hover:bg-accent-press text-white disabled:opacity-60`}
                >
                  {reprint === 'printing' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Printer className="w-5 h-5" />}
                  {failed.includes(open.id) ? 'Print again, free' : 'Reprint'}
                </button>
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
                <div className="px-3 py-2 text-[16px] text-stage-muted flex justify-between gap-2">
                  {time(s.createdAt)}
                  {failed.includes(s.id) && <span className="text-stage-ink font-medium">Not printed</span>}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
