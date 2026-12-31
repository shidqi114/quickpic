/**
 * Sales, Bypasses, voucher uses and pickups wait on the booth's computer until the cloud has them. Without
 * internet the cloud gives no answer at all, and a restart forgets what was only being sent.
 * Imports nothing from the browser or Firebase: tests load it directly.
 */
import type { DocData, DocStore } from '../cloud/store.ts';
import { problemOf } from '../problem.ts';

const COLLECTIONS = ['transactions', 'bypassLog', 'voucherUses', 'pickups'];

type Entry = DocData & { boothId: string };

export function createOutbox(local: DocStore, cloud: DocStore) {
  /** On their way since the app started. The cloud takes a record only once. */
  const sending = new Set<string>();
  /** A pickup changes: what was noted while an older state of it was on its way follows after that one. */
  const drop = async (path: string, sent: DocData) => {
    const now = await local.get(path);
    if (now && JSON.stringify(now) !== JSON.stringify(sent)) return now;
    await local.remove(path);
    return null;
  };

  /** A voucher use is no record in the cloud: it adds one to the voucher's count. */
  const deliver = (path: string, data: DocData) => (path.startsWith('voucherUses/') ? cloud.add(`vouchers/${data.voucher}`, 'usageCount', 1) : cloud.set(path, data));

  const send = async (path: string, data: DocData, boothId: string) => {
    if (sending.has(path)) return;
    sending.add(path);
    let newer: DocData | null = null;
    try {
      await deliver(path, data);
      newer = await drop(path, data);
    } catch (err) {
      if (problemOf(err) !== 'denied') return;
      // Refused, though the cloud still lets this booth in: an earlier try had arrived, the voucher is gone,
      // or another booth has the pickup.
      const known = await cloud.get(`booths/${boothId}`).catch(() => null);
      if (known) newer = await drop(path, data);
    } finally {
      sending.delete(path);
    }
    if (newer) await send(path, newer, boothId);
  };

  const kept = (ownerId: string) => Promise.all(COLLECTIONS.map(async (col) => ({ col, docs: await local.list<DocData>(col, [['ownerId', ownerId]]) })));

  return {
    /** How many records the cloud doesn't have yet. */
    async size(ownerId: string) {
      return cloud.kind === 'local' ? 0 : (await kept(ownerId)).reduce((n, { docs }) => n + docs.length, 0);
    },
    /** Keeps a record here and sends it. Done as soon as it is kept, so nobody waits for the cloud. */
    async add(path: string, data: Entry) {
      const full = (err: unknown) => console.warn('Not kept on this computer:', path, err);
      // The demo has no cloud: this browser is where everything stays.
      if (cloud.kind === 'local') return deliver(path, data).catch(full);
      // With full storage the cloud is the only place left for it.
      await local.set(path, data).catch(full);
      void send(path, data, data.boothId);
    },
    /** Sends what is still here: from before a restart, or refused earlier. */
    async flush({ ownerId, boothId }: { ownerId: string; boothId: string }) {
      if (cloud.kind === 'local') return;
      for (const { col, docs } of await kept(ownerId)) {
        for (const { id, ...data } of docs) void send(`${col}/${id}`, data, boothId);
      }
    },
  };
}
