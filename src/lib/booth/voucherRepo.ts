import { stripUndefined, withFallback } from '@/lib/cloud';
import { INITIAL_VOUCHERS } from '@/lib/constants';
import { toOwnerVoucher, voucherDocId, type OwnerVoucher } from './vouchers';
import { ownerDocs } from './ownerDocs';
import type { LocalPairing } from './pairing';

const docs = ownerDocs<OwnerVoucher>('vouchers', toOwnerVoucher);
const SEEDED = (ownerId: string) => `quickpic_vouchers_seeded_${ownerId}`;

export async function saveVoucher(v: OwnerVoucher) {
  const { ownerId, ...rest } = v;
  await withFallback((s) => s.set(`vouchers/${voucherDocId(ownerId, v.code)}`, stripUndefined({ ownerId, ...rest })));
}

export async function deleteVoucher(ownerId: string, code: string) {
  await withFallback((s) => s.remove(`vouchers/${voucherDocId(ownerId, code)}`));
}

/** The first visit copies the starter codes in, so codes already printed on flyers keep working. */
export async function listVouchers(ownerId: string): Promise<OwnerVoucher[]> {
  const read = async () =>
    docs.parseAll((await withFallback((s) => s.list<Record<string, unknown>>('vouchers', [['ownerId', ownerId]]))).result);
  let list = await read();
  if (list.length === 0 && typeof window !== 'undefined' && !localStorage.getItem(SEEDED(ownerId))) {
    await Promise.all(INITIAL_VOUCHERS.map((v) => saveVoucher({ ...v, ownerId })));
    localStorage.setItem(SEEDED(ownerId), '1');
    list = await read();
  }
  return list.sort((a, b) => a.code.localeCompare(b.code));
}

export async function countVoucherUse(v: OwnerVoucher) {
  await saveVoucher({ ...v, usageCount: v.usageCount + 1 });
}

export const useOwnerVouchers = (pairing: LocalPairing, idle: boolean) => docs.useDocs(pairing, idle);
