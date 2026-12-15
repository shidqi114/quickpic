import { VoucherCode, PhotoboothPackage, PaymentDetails } from '@/types/photobooth';
import { INITIAL_VOUCHERS, STAFF_BYPASS_PIN } from '@/lib/constants';
import { checkVoucher } from '@/lib/booth/vouchers';

export function validateVoucher(code: string, currentTotal: number, list: VoucherCode[] = INITIAL_VOUCHERS): { valid: boolean; discountAmount: number; finalTotal: number; voucher?: VoucherCode; message: string } {
  const res = checkVoucher(list, code, currentTotal);
  if (!res.valid) return { valid: false, discountAmount: 0, finalTotal: currentTotal, message: 'Invalid or expired voucher code' };
  return { valid: true, discountAmount: res.discount, finalTotal: res.total, voucher: res.voucher, message: `Voucher applied: ${res.voucher.description}` };
}

export function generateDynamicQRIS(amount: number, transactionId: string): string {
  // Standard EMVCo / QRIS string simulation for Indonesian E-Wallets
  // 000201 (Payload format) 010212 (Point of initiation: Dynamic) ...
  return `00020101021226590014ID.LINKAJA.WWW0118936009110021${transactionId}520458125303360540${amount}5802ID5914QUICKPIC BOOTH6007JAKARTA62070703A016304${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
}

export function verifyStaffPin(pin: string): boolean {
  return pin === STAFF_BYPASS_PIN;
}
