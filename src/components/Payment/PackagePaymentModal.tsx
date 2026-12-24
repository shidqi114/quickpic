'use client';

import type { StaffMember } from '@/lib/booth/staff';
import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { PhotoboothPackage, PaymentDetails, VoucherCode } from '@/types/photobooth';
import { generateDynamicQRIS } from '@/lib/payments';
import { categoryName } from '@/lib/booth/frames';
import { checkVoucher, discountFor } from '@/lib/booth/vouchers';
import { paymentTotal, rupiah, sessionsIn } from '@/lib/booth/pricing';
import { StaffPinPad } from '@/components/ux/StaffAccess';
import type { WelcomeLanguage } from '@/types/photobooth';

interface PackagePaymentModalProps {
  language?: WelcomeLanguage;
  packages: PhotoboothPackage[];
  /** 0 when this booth sells no extra prints. */
  extraPrintPrice: number;
  pin: string;
  staff?: StaffMember[];
  reloadStaff: () => Promise<StaffMember[] | null>;
  outletId?: string;
  /** This booth's typed location. Undefined while the booth record hasn't loaded. */
  location?: string;
  vouchers?: VoucherCode[];
  onBack: () => void;
  onPaymentSuccess: (packageSelected: PhotoboothPackage, payment: PaymentDetails, extraCopies: number, staffId?: string) => void;
}

const COPY: Record<WelcomeLanguage, {
  kicker: string;
  title: string;
  extraPrints: string;
  extraPrice: (price: string) => string;
  promoLabel: string;
  apply: string;
  voucherOk: (d: string) => string;
  voucherBad: Record<'unknown' | 'off' | 'expired' | 'early' | 'used' | 'place', string>;
  payDue: string;
  qrisLabel: string;
  scanHint: string;
  confirm: string;
  staffPin: string;
  back: string;
  names: Record<string, string>;
  prints: (n: number) => string;
}> = {
  en: {
    kicker: 'Choose your session',
    title: 'Package and extras',
    extraPrints: 'Extra prints',
    extraPrice: (p) => `${p} each`,
    promoLabel: 'Promo or voucher code',
    apply: 'Apply',
    voucherOk: (d) => `Voucher applied${d ? `: ${d}` : ''}`,
    voucherBad: { unknown: 'Code not found', off: 'This code is turned off', expired: 'This code has expired', early: 'This code is not valid yet', used: 'This code has been used up', place: 'This code is not valid here' },
    payDue: 'To pay',
    qrisLabel: 'Scan to pay with QRIS',
    scanHint: 'GoPay, OVO, DANA, BCA or any banking app',
    confirm: 'Payment done',
    staffPin: 'Staff PIN',
    back: 'Back',
    names: { session: 'Session', bundle: 'Bundle', 'sessions-2': '2 sessions', 'sessions-3': '3 sessions' },
    prints: (n) => `${n} print${n === 1 ? '' : 's'}`,
  },
  id: {
    kicker: 'Pilih sesi Anda',
    title: 'Paket dan tambahan',
    extraPrints: 'Cetakan tambahan',
    extraPrice: (p) => `${p} per cetakan`,
    promoLabel: 'Kode promo atau voucher',
    apply: 'Pakai',
    voucherOk: (d) => `Voucher dipakai${d ? `: ${d}` : ''}`,
    voucherBad: { unknown: 'Kode tidak ditemukan', off: 'Kode ini dinonaktifkan', expired: 'Kode ini sudah kedaluwarsa', early: 'Kode ini belum berlaku', used: 'Kode ini sudah habis dipakai', place: 'Kode ini tidak berlaku di sini' },
    payDue: 'Total bayar',
    qrisLabel: 'Pindai untuk bayar dengan QRIS',
    scanHint: 'GoPay, OVO, DANA, BCA, atau aplikasi bank apa pun',
    confirm: 'Sudah dibayar',
    staffPin: 'PIN staf',
    back: 'Kembali',
    names: { session: 'Sesi', bundle: 'Paket', 'sessions-2': '2 sesi', 'sessions-3': '3 sesi' },
    prints: (n) => `${n} cetakan`,
  },
};

const newTransactionId = () => 'TRX_' + crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();

/** Loaded for one guest at a time: a voucher or extra print must not reach the next one. */
export const PackagePaymentModal: React.FC<PackagePaymentModalProps> = ({
  language = 'en',
  packages,
  extraPrintPrice,
  pin,
  staff,
  reloadStaff,
  outletId,
  location,
  vouchers,
  onBack,
  onPaymentSuccess,
}) => {
  const copy = COPY[language];
  const [selectedId, setSelectedId] = useState(packages[0]?.id);
  const selectedPackage = packages.find((p) => p.id === selectedId) ?? packages[0];
  const [extraPrints, setExtraPrints] = useState<number>(0);
  const [voucherCodeInput, setVoucherCodeInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState<VoucherCode | null>(null);
  const [voucherMessage, setVoucherMessage] = useState<string | null>(null);
  // The QR shown and the payment sent on confirm carry the same ID.
  const [transactionId] = useState(newTransactionId);

  const [isStaffPinOpen, setIsStaffPinOpen] = useState(false);

  const baseTotal = paymentTotal(selectedPackage.price, extraPrints, extraPrintPrice);

  const finalTotal = appliedVoucher ? baseTotal - discountFor(appliedVoucher, baseTotal) : baseTotal;

  const qrisString = generateDynamicQRIS(finalTotal, transactionId);
  const priceText = rupiah;

  const handleApplyVoucher = () => {
    const res = checkVoucher(vouchers ?? [], voucherCodeInput, baseTotal, undefined, { outletId, location });
    setAppliedVoucher(res.valid ? res.voucher : null);
    setVoucherMessage(res.valid ? copy.voucherOk(res.voucher.description) : copy.voucherBad[res.reason]);
  };

  const handleStaffBypassSubmit = (who: StaffMember | null) => {
    setIsStaffPinOpen(false);
    onPaymentSuccess(
      selectedPackage,
      {
        method: 'cash_bypass',
        amount: finalTotal,
        transactionId: 'CASH_' + transactionId,
        status: 'bypassed',
        staffBypassPinUsed: true,
        voucherApplied: appliedVoucher || undefined,
      },
      extraPrints,
      who?.userId
    );
  };

  const handleSimulateQRISPayment = () => {
    onPaymentSuccess(
      selectedPackage,
      {
        method: 'qris_midtrans',
        amount: finalTotal,
        transactionId,
        qrisPayloadString: qrisString,
        status: 'settled',
        voucherApplied: appliedVoucher || undefined,
      },
      extraPrints
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-stage text-stage-ink font-display select-none overflow-y-auto">
      <div className="min-h-screen grid lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] gap-0">
        <section className="p-6 md:p-[4vw] flex flex-col gap-8">
          <header>
            <p className="text-base text-stage-muted">{copy.kicker}</p>
            <h2 className="mt-1 text-[clamp(32px,3.4vw,56px)] leading-none font-semibold tracking-[-0.03em]">{copy.title}</h2>
          </header>

          <div className="grid gap-3">
            {packages.map((pkg) => {
              const selected = selectedPackage.id === pkg.id;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setSelectedId(pkg.id)}
                  aria-pressed={selected}
                  className={`text-left p-5 rounded border flex items-center justify-between gap-6 cursor-pointer min-h-[84px] ${
                    selected ? 'border-stage-ink bg-stage-2' : 'border-stage-line bg-stage hover:bg-stage-2'
                  }`}
                >
                  <span className="text-[22px] font-medium">{pkg.category ? categoryName(pkg.category, language) : copy.names[pkg.id] ?? pkg.name}</span>
                  <span className="text-right shrink-0 grid gap-1">
                    <span className="text-[24px] font-medium tabular-nums">{pkg.formattedPrice}</span>
                    {pkg.physicalPrintsCount > 0 && <span className="text-[14px] text-stage-muted">{copy.prints(pkg.physicalPrintsCount * sessionsIn(pkg))}</span>}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {extraPrintPrice > 0 && (
              <div className="p-5 rounded border border-stage-line flex items-center justify-between gap-4">
                <div>
                  <p className="text-[18px] font-medium">{copy.extraPrints}</p>
                  <p className="text-[14px] text-stage-muted">{copy.extraPrice(rupiah(extraPrintPrice))}</p>
                </div>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    aria-label="Remove one print"
                    onClick={() => setExtraPrints(Math.max(0, extraPrints - 1))}
                    className="w-12 h-12 rounded border border-stage-line text-[24px] hover:bg-stage-2 cursor-pointer"
                  >
                    −
                  </button>
                  <span className="w-8 text-center text-[22px] font-medium tabular-nums">{extraPrints}</span>
                  <button
                    type="button"
                    aria-label="Add one print"
                    onClick={() => setExtraPrints(extraPrints + 1)}
                    className="w-12 h-12 rounded border border-stage-line text-[24px] hover:bg-stage-2 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            <div className="grid gap-2">
              <label htmlFor="promo" className="text-[16px] text-stage-muted">{copy.promoLabel}</label>
              <div className="flex gap-2">
                <input
                  id="promo"
                  type="text"
                  value={voucherCodeInput}
                  onChange={(e) => setVoucherCodeInput(e.target.value.toUpperCase())}
                  className="flex-1 h-12 px-4 rounded border border-stage-line bg-stage-2 text-[18px] tracking-wider placeholder:text-stage-muted/60 focus:outline-2 focus:outline-accent"
                />
                <button
                  type="button"
                  onClick={handleApplyVoucher}
                  className="h-12 px-5 rounded border border-stage-line bg-stage-2 text-[16px] font-medium cursor-pointer hover:bg-stage-3"
                >
                  {copy.apply}
                </button>
              </div>
              {voucherMessage && (
                <p role="status" className={`text-[15px] ${appliedVoucher ? 'text-emerald-400' : 'text-red-400'}`}>
                  {voucherMessage}
                </p>
              )}
            </div>
          </div>
        </section>

        <aside className="p-6 md:p-[4vw] lg:p-8 bg-stage-2 flex flex-col justify-between gap-8 border-t lg:border-t-0 lg:border-l border-stage-line">
          <div className="grid gap-6">
            <div className="grid gap-1">
              <span className="text-[16px] text-stage-muted">{copy.payDue}</span>
              <span className="text-[clamp(36px,3.4vw,56px)] leading-none font-semibold tracking-[-0.02em] tabular-nums whitespace-nowrap">{priceText(finalTotal)}</span>
            </div>
            <div className="bg-white text-ink rounded p-6 grid justify-items-center gap-4">
              <p className="text-[15px] font-medium">{copy.qrisLabel}</p>
              <QRCodeSVG value={qrisString} size={220} level="M" />
              <p className="text-[14px] text-muted text-center">{copy.scanHint}</p>
            </div>
          </div>

          <div className="grid gap-3">
            <button
              type="button"
              onClick={handleSimulateQRISPayment}
              className="h-16 rounded bg-accent hover:bg-accent-press text-white text-[20px] font-medium cursor-pointer active:translate-y-px"
            >
              {copy.confirm}
            </button>
            <div className="flex justify-between items-center gap-4">
              <button type="button" onClick={onBack} className="h-11 px-2 text-[15px] text-stage-muted cursor-pointer hover:text-stage-ink">
                {copy.back}
              </button>
              <button
                type="button"
                onClick={() => setIsStaffPinOpen(true)}
                className="h-11 px-2 text-[15px] text-stage-muted underline underline-offset-4 cursor-pointer hover:text-stage-ink"
              >
                {copy.staffPin}
              </button>
            </div>
          </div>
        </aside>

        {isStaffPinOpen && (
          <StaffPinPad pin={pin} staff={staff} reloadStaff={reloadStaff} needBypass onSuccess={handleStaffBypassSubmit} onCancel={() => setIsStaffPinOpen(false)} />
        )}
      </div>
    </div>
  );
};
