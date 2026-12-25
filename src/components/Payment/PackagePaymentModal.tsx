'use client';

import { useState } from 'react';
import { Check, KeyRound, Minus, Plus, Ticket, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { PushButton, Screen } from '@/components/ui/kiosk';
import { LetterKeys, PadScreen } from '@/components/ux/KeyPad';
import { StaffPinPad } from '@/components/ux/StaffAccess';
import { categoryName } from '@/lib/booth/frames';
import { paymentTotal, rupiah, sessionsIn } from '@/lib/booth/pricing';
import { newPaymentId } from '@/lib/booth/purchase';
import type { StaffMember } from '@/lib/booth/staff';
import { checkVoucher, discountFor } from '@/lib/booth/vouchers';
import { generateDynamicQRIS } from '@/lib/payments';
import type { PaymentDetails, PhotoboothPackage, VoucherCode, WelcomeLanguage } from '@/types/photobooth';

interface PackagePaymentModalProps {
  language: WelcomeLanguage;
  packages: PhotoboothPackage[];
  /** 0 when this booth sells no extra prints. */
  extraPrintPrice: number;
  pin: string;
  staff?: StaffMember[];
  reloadStaff: () => Promise<StaffMember[] | null>;
  outletId?: string;
  /** This booth's typed location. Undefined while the booth record hasn't loaded. */
  location?: string;
  vouchers: VoucherCode[];
  onBack: () => void;
  onPaymentSuccess: (packageSelected: PhotoboothPackage, payment: PaymentDetails, extraCopies: number, staffId?: string) => void;
}

const COPY: Record<WelcomeLanguage, {
  title: string;
  extraPrints: string;
  each: (price: string) => string;
  fewer: string;
  more: string;
  voucher: string;
  apply: string;
  remove: string;
  voucherBad: Record<'unknown' | 'off' | 'expired' | 'early' | 'used' | 'place', string>;
  scan: string;
  confirm: string;
  free: string;
  start: string;
  staffPin: string;
  back: string;
  names: Record<string, string>;
  prints: (n: number) => string;
}> = {
  en: {
    title: 'Pick your session',
    extraPrints: 'Extra prints',
    each: (p) => `${p} each`,
    fewer: 'One less',
    more: 'One more',
    voucher: 'Voucher',
    apply: 'Apply',
    remove: 'Remove',
    voucherBad: { unknown: 'Code not found', off: 'This code is turned off', expired: 'This code has expired', early: 'This code is not valid yet', used: 'This code has been used up', place: 'This code is not valid here' },
    scan: 'Pay with QRIS',
    confirm: 'Payment done',
    free: 'Free',
    start: 'Start',
    staffPin: 'Staff PIN',
    back: 'Back',
    names: { session: 'Session', bundle: 'Bundle', 'sessions-2': '2 sessions', 'sessions-3': '3 sessions' },
    prints: (n) => `${n} print${n === 1 ? '' : 's'}`,
  },
  id: {
    title: 'Pilih sesi Anda',
    extraPrints: 'Cetakan tambahan',
    each: (p) => `${p} per cetakan`,
    fewer: 'Kurangi satu',
    more: 'Tambah satu',
    voucher: 'Voucher',
    apply: 'Pakai',
    remove: 'Hapus',
    voucherBad: { unknown: 'Kode tidak ditemukan', off: 'Kode ini dinonaktifkan', expired: 'Kode ini sudah kedaluwarsa', early: 'Kode ini belum berlaku', used: 'Kode ini sudah habis dipakai', place: 'Kode ini tidak berlaku di sini' },
    scan: 'Bayar dengan QRIS',
    confirm: 'Sudah dibayar',
    free: 'Gratis',
    start: 'Mulai',
    staffPin: 'PIN staf',
    back: 'Kembali',
    names: { session: 'Sesi', bundle: 'Paket', 'sessions-2': '2 sesi', 'sessions-3': '3 sesi' },
    prints: (n) => `${n} cetakan`,
  },
};

const round = 'w-14 h-14 rounded-2xl bg-stage-3 grid place-items-center cursor-pointer disabled:opacity-40 disabled:cursor-default';

/** Loaded for one guest at a time: a voucher or extra print must not reach the next one. */
export function PackagePaymentModal({ language, packages, extraPrintPrice, pin, staff, reloadStaff, outletId, location, vouchers, onBack, onPaymentSuccess }: PackagePaymentModalProps) {
  const copy = COPY[language];
  const [pkg, setPkg] = useState(packages[0]);
  const [extraPrints, setExtraPrints] = useState(0);
  const [voucher, setVoucher] = useState<VoucherCode | null>(null);
  const [open, setOpen] = useState<null | 'voucher' | 'pin'>(null);
  // The QR shown and the payment sent on confirm carry the same ID.
  const [transactionId] = useState(newPaymentId);

  const gross = paymentTotal(pkg.price, extraPrints, extraPrintPrice);
  const discount = voucher ? discountFor(voucher, gross) : 0;
  const total = gross - discount;
  const qris = generateDynamicQRIS(total, transactionId);
  const voucherApplied = voucher ?? undefined;

  const bypass = (who: StaffMember | null) =>
    onPaymentSuccess(
      pkg,
      { method: 'cash_bypass', amount: total, transactionId: 'CASH_' + transactionId, status: 'bypassed', staffBypassPinUsed: true, voucherApplied },
      extraPrints,
      who?.userId
    );
  const paid = () => onPaymentSuccess(pkg, { method: 'qris_midtrans', amount: total, transactionId, qrisPayloadString: qris, status: 'settled', voucherApplied }, extraPrints);

  return (
    <>
      <Screen
        title={copy.title}
        back={
          <>
            <PushButton onClick={onBack}>{copy.back}</PushButton>
            <PushButton onClick={() => setOpen('pin')}>
              <KeyRound className="w-6 h-6" /> {copy.staffPin}
            </PushButton>
          </>
        }
        next={
          <PushButton tone="main" onClick={paid}>
            {total > 0 ? copy.confirm : copy.start}
          </PushButton>
        }
      >
        <div className="h-full grid gap-8 landscape:grid-rows-1 landscape:grid-cols-[minmax(0,1fr)_25rem] portrait:grid-rows-[minmax(0,1fr)_auto]">
          <div className="min-h-0 overflow-y-auto grid content-center-safe gap-3">
            {packages.map((p) => {
              const on = p.id === pkg.id;
              const prints = p.physicalPrintsCount * sessionsIn(p);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPkg(p)}
                  aria-pressed={on}
                  className={`min-h-[5.5rem] px-7 py-3 rounded-3xl flex items-center gap-6 text-left cursor-pointer ${on ? 'bg-stage-ink text-stage' : 'bg-stage-2'}`}
                >
                  <span className={`w-11 h-11 shrink-0 rounded-full grid place-items-center ${on ? 'bg-accent text-accent-ink' : 'bg-stage-3'}`}>{on && <Check className="w-7 h-7" strokeWidth={3} />}</span>
                  <span className="flex-1 grid gap-1">
                    <span className="poster text-[2.25rem]">{p.category ? categoryName(p.category, language) : copy.names[p.id] ?? p.name}</span>
                    {prints > 0 && <span className="text-[1.25rem] opacity-70">{copy.prints(prints)}</span>}
                  </span>
                  <span className="poster text-[2.25rem] tabular-nums whitespace-nowrap">{p.formattedPrice}</span>
                </button>
              );
            })}
            {extraPrintPrice > 0 && (
              <div className="min-h-[5.5rem] px-7 py-3 rounded-3xl bg-stage-2 flex items-center gap-5">
                <span className="flex-1 grid">
                  <span className="text-[1.6rem] font-semibold">{copy.extraPrints}</span>
                  <span className="text-[1.25rem] text-stage-muted">{copy.each(rupiah(extraPrintPrice))}</span>
                </span>
                <button type="button" aria-label={copy.fewer} disabled={extraPrints === 0} onClick={() => setExtraPrints(extraPrints - 1)} className={round}>
                  <Minus className="w-7 h-7" />
                </button>
                <span className="poster w-12 text-center text-[2.25rem] tabular-nums">{extraPrints}</span>
                <button type="button" aria-label={copy.more} onClick={() => setExtraPrints(extraPrints + 1)} className={round}>
                  <Plus className="w-7 h-7" />
                </button>
              </div>
            )}
            {voucher ? (
              <div className="min-h-[4.5rem] px-7 py-3 rounded-3xl bg-stage-2 flex items-center gap-5">
                <Ticket className="w-8 h-8 shrink-0" />
                <span className="flex-1 min-w-0 grid">
                  <span className="text-[1.6rem] font-semibold">{voucher.code}</span>
                  {voucher.description && <span className="text-[1.25rem] text-stage-muted truncate">{voucher.description}</span>}
                </span>
                <span className="poster text-[1.75rem] tabular-nums whitespace-nowrap">−{rupiah(discount)}</span>
                <button type="button" aria-label={copy.remove} onClick={() => setVoucher(null)} className={round}>
                  <X className="w-7 h-7" />
                </button>
              </div>
            ) : (
              vouchers.length > 0 && (
                <button type="button" onClick={() => setOpen('voucher')} className="min-h-[4.5rem] px-7 rounded-3xl border-[0.15rem] border-dashed border-stage-line flex items-center gap-5 text-[1.6rem] font-semibold cursor-pointer">
                  <Ticket className="w-8 h-8" /> {copy.voucher}
                </button>
              )
            )}
          </div>

          <div className="landscape:self-center p-7 rounded-[2rem] bg-white text-ink grid landscape:justify-items-center portrait:grid-cols-[auto_1fr] items-center gap-x-8 gap-y-5">
            {total > 0 ? (
              <>
                <div className="portrait:order-last grid gap-2 landscape:text-center">
                  <span className="text-[1.4rem] font-medium">{copy.scan}</span>
                  <span className="poster text-[3.5rem] tabular-nums whitespace-nowrap">{rupiah(total)}</span>
                </div>
                <QRCodeSVG value={qris} level="M" className="w-[20rem] portrait:w-[15rem] h-auto aspect-square" />
              </>
            ) : (
              <span className="poster text-[5rem]">{copy.free}</span>
            )}
          </div>
        </div>
      </Screen>

      {open === 'pin' && <StaffPinPad language={language} pin={pin} staff={staff} reloadStaff={reloadStaff} needBypass onSuccess={bypass} onCancel={() => setOpen(null)} />}
      {open === 'voucher' && (
        <VoucherPad
          copy={copy}
          check={(code) => checkVoucher(vouchers, code, gross, undefined, { outletId, location })}
          onUse={(v) => {
            setVoucher(v);
            setOpen(null);
          }}
          onCancel={() => setOpen(null)}
        />
      )}
    </>
  );
}

function VoucherPad({ copy, check, onUse, onCancel }: { copy: (typeof COPY)['en']; check: (code: string) => ReturnType<typeof checkVoucher>; onUse: (voucher: VoucherCode) => void; onCancel: () => void }) {
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState('');
  const type = (value: string) => {
    setCode(value.toUpperCase());
    setProblem('');
  };
  return (
    <PadScreen title={copy.voucher} onClose={onCancel}>
      <form
        className="w-full grid justify-items-center gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          const res = check(code);
          if (res.valid) onUse(res.voucher);
          else setProblem(copy.voucherBad[res.reason]);
        }}
      >
        <div className="w-full max-w-[46rem] flex items-stretch gap-4">
          <input
            autoFocus
            type="text"
            inputMode="none"
            autoComplete="off"
            value={code}
            onChange={(e) => type(e.target.value)}
            aria-label={copy.voucher}
            className="poster min-w-0 flex-1 h-20 px-6 rounded-2xl bg-white text-ink text-[2.75rem] tracking-[0.04em] outline-none"
          />
          <PushButton type="submit" tone="main" disabled={!code.trim()} className="h-20">
            {copy.apply}
          </PushButton>
        </div>
        <p role="alert" className="min-h-8 text-[1.4rem]">
          {problem}
        </p>
        <div className="contents" onPointerDown={(e) => e.preventDefault()}>
          <LetterKeys value={code} onChange={type} caps="all" signs="-" />
        </div>
      </form>
    </PadScreen>
  );
}
