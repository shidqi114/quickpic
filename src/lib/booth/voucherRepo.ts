import { stripUndefined, withFallback } from '@/lib/cloud';
import { isUntouchedStarter, toOwnerVoucher, voucherDocId, type OwnerVoucher } from './vouchers';
import { ownerDocs } from './ownerDocs';
import type { LocalPairing } from './pairing';

const docs = ownerDocs<OwnerVoucher>('vouchers', toOwnerVoucher);
const RETIRED = (ownerId: string) => `quickpic_vouchers_retired_${ownerId}`;

export async function saveVoucher(v: OwnerVoucher) {
  const { ownerId, ...rest } = v;
  await withFallback((s) => s.set(`vouchers/${voucherDocId(ownerId, v.code)}`, stripUndefined({ ownerId, ...rest })));
}

export async function deleteVoucher(ownerId: string, code: string) {
  await withFallback((s) => s.remove(`vouchers/${voucherDocId(ownerId, code)}`));
}

/** Switches off untouched starter codes once per browser, so an Owner who turns one back on keeps it. */
export async function listVouchers(ownerId: string): Promise<OwnerVoucher[]> {
  const read = async () => docs.parseAll((await withFallback((s) => s.list<Record<string, unknown>>('vouchers', [['ownerId', ownerId]]))).result);
  let list = await read();
  if (typeof window !== 'undefined' && !localStorage.getItem(RETIRED(ownerId))) {
    const stale = list.filter(isUntouchedStarter);
    if (stale.length) {
      await Promise.all(stale.map((v) => saveVoucher({ ...v, isActive: false }))).catch(() => {});
      list = await read();
    }
    if (!list.some(isUntouchedStarter)) localStorage.setItem(RETIRED(ownerId), '1');
  }
  return list.sort((a, b) => a.code.localeCompare(b.code));
}

export async function countVoucherUse(v: OwnerVoucher) {
  // Only the use count, so a booth can't rewrite the voucher.
  const path = `vouchers/${voucherDocId(v.ownerId, v.code)}`;
  await withFallback((s) => s.set(path, { usageCount: v.usageCount + 1 }, { merge: true }));
}

export const useOwnerVouchers = (pairing: LocalPairing, idle: boolean) => docs.useDocs(pairing, idle);
