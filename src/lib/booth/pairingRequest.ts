// Pairing with a phone. The photobox shows a QR code and waits for whoever scans it. The dashboard's side answers.
import { checkClock, timeNow } from '@/lib/clock';
import { ownerStore } from '@/lib/cloud';
import { deviceFirebase } from '@/lib/cloud/device';
import { problemOf } from '@/lib/problem';
import { newBoothId, newRequestNumber, REQUEST_TTL_MS, type PairingRequest } from './pairing';

const pathOf = (id: string) => `pairingRequests/${id}`;
const RENEW_MS = REQUEST_TTL_MS - 60_000;
const AGAIN_MS = 15_000;
const LAST = 'quickpic_pairing_request';

export type Shown = { id: string; number: string };

/**
 * Photobox: asks to be paired until it is stopped. `show` gets what to put on the screen, or null while there is
 * nothing to scan. `onCode` gets the code that somebody answered with.
 */
export function askToBePaired(show: (request: Shown | null) => void, onCode: (code: string) => void): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let unwatch = () => {};
  const store = ownerStore();
  /** Nobody can answer the last one any more. */
  const forget = async () => {
    const id = localStorage.getItem(LAST);
    if (!id) return;
    localStorage.removeItem(LAST);
    await store.remove(pathOf(id)).catch(() => {});
  };
  const later = (ms: number) => {
    if (!stopped) timer = setTimeout(ask, ms);
  };
  async function ask() {
    unwatch();
    const [uid] = await Promise.all([deviceFirebase()?.ready, checkClock()]);
    if (stopped) return;
    // Without a cloud there is no way from a phone to this computer.
    if (!uid) return show(null);
    const id = newBoothId();
    const number = newRequestNumber();
    try {
      await forget();
      const request: PairingRequest = { deviceUid: uid, number, expiresAt: timeNow() + REQUEST_TTL_MS };
      await store.set(pathOf(id), { ...request });
    } catch (err) {
      if (stopped) return;
      show(null);
      // The access rules of this Owner's cloud are older than this. Then the ten digits have to do.
      if (problemOf(err) !== 'denied') later(AGAIN_MS);
      return;
    }
    localStorage.setItem(LAST, id);
    if (stopped) return void forget();
    show({ id, number });
    unwatch = store.watch<PairingRequest>(pathOf(id), (found) => {
      if (stopped || !found?.code) return;
      unwatch();
      clearTimeout(timer);
      show(null);
      void forget();
      onCode(found.code);
      // Still here after that? Then the code didn't work.
      later(AGAIN_MS);
    });
    later(RENEW_MS);
  }
  void ask();
  return () => {
    stopped = true;
    clearTimeout(timer);
    unwatch();
    void forget();
  };
}

/** Dashboard: the request behind a QR code. Null when it was answered already, or is too old. */
export async function readRequest(id: string): Promise<PairingRequest | null> {
  try {
    return await ownerStore().get<PairingRequest>(pathOf(id));
  } catch (err) {
    // The rules hide such a request like one that was never there.
    if (problemOf(err) === 'denied') return null;
    throw err;
  }
}

/** Dashboard: answers the photobox with a pairing code. */
export const answerRequest = (id: string, code: string) => ownerStore().set(pathOf(id), { code }, { merge: true });
