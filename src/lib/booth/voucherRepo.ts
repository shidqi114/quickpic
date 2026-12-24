import { ownerStore, storeOf, stripUndefined } from '@/lib/cloud';
import { isUntouchedStarter, toOwnerVoucher, voucherDocId, type OwnerVoucher } from './vouchers';
import { ownerDocs } from './ownerDocs';

const docs = ownerDocs<OwnerVoucher>('vouchers', toOwnerVoucher);
const RETIRED = (ownerId: string) => `quickpic_vouchers_retired_${ownerId}`;
const pathOf = (ownerId: string, code: string) => `vouchers/${voucherDocId(ownerId, code)}`;

/** Booth: the Owner's vouchers. */
export const useOwnerVouchers = docs.useDocs;

/** Saving a change merges, so a field that was taken off is written empty. */
const EMPTY = { validFrom: '', maxUses: 0, frameId: '', outletId: '', location: '' };

export async function createVoucher(v: OwnerVoucher) {
  await ownerStore().set(pathOf(v.ownerId, v.code), stripUndefined(v));
}

/** Changes a voucher. The use count is left out: booths may have raised it since the page was opened. */
export async function saveVoucher(v: OwnerVoucher) {
  const { usageCount: _, ...rest } = v;
  await ownerStore().set(pathOf(v.ownerId, v.code), { ...EMPTY, ...stripUndefined(rest) }, { merge: true });
}

export async function deleteVoucher(ownerId: string, code: string) {
  await ownerStore().remove(pathOf(ownerId, code));
}

/** Switches off untouched starter codes once per browser, so an Owner who turns one back on keeps it. */
export async function listVouchers(ownerId: string): Promise<OwnerVoucher[]> {
  let list = await docs.list(ownerId);
  if (!localStorage.getItem(RETIRED(ownerId))) {
    const off = list.filter(isUntouchedStarter).map((v) => ({ ...v, isActive: false }));
    const done = await Promise.all(off.map(saveVoucher)).then(() => true, () => false);
    if (done) {
      list = list.map((v) => off.find((o) => o.code === v.code) ?? v);
      localStorage.setItem(RETIRED(ownerId), '1');
    }
  }
  return list.sort((a, b) => a.code.localeCompare(b.code));
}

/** Booth: counts one use. */
export const countVoucherUse = (v: OwnerVoucher) => storeOf('firestore').add(pathOf(v.ownerId, v.code), 'usageCount', 1);
