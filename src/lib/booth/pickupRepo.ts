// Failed prints that guests collect themselves: what the booths tell each other about them.
import { useEffect, useState } from 'react';
import { storeOf, type DocData } from '@/lib/cloud';
import { timeNow } from '@/lib/clock';
import { printPicture, type PrintFailure, type PrintResult } from '@/lib/hardware/daemon-client';
import { problemOf, within } from '@/lib/problem';
import { getLocalSessions, getPhotoSession } from '@/lib/sessions';
import { follow } from './ownerDocs';
import type { LocalPairing } from './pairing';
import { makePickup, pickupCode, pickupNews, pickupState, toPickup, type Pickup } from './pickup';
import { savePickup } from './repo';
import { hasPhotos } from './sessionAssets';
import { addSheets, failedPrints, recordJob, recordPickup, recordPrint, toldPickups } from './sessionNotes';
import type { BoothConfig } from './settings';

/** The cloud's answer to a guest who stands in front of the booth. */
const ANSWER_MS = 6_000;

const stripHere = (id: string) => {
  const session = getLocalSessions()[id];
  return session && hasPhotos(session) ? session.compositeUrl : '';
};

/** Booth: lets guests collect the prints that it owes, and closes those that came out after all. */
export function tellPickups(pairing: LocalPairing, config: BoothConfig) {
  for (const news of pickupNews(failedPrints(), toldPickups(), (id) => stripHere(id) !== '')) {
    recordPickup(news.id, news.open ? news.prints : null);
    void savePickup(makePickup(pairing, config, news, timeNow()));
  }
}

/** Booth: forgets a print of its own that is no longer open, once it is certain that another booth has printed it. */
async function forgetCollected(source: LocalPairing['source'], open: Pickup[]) {
  for (const [id, prints] of Object.entries(toldPickups())) {
    if (prints === 0 || open.some((p) => p.id === id)) continue;
    // Or the cloud hasn't heard of it yet.
    const now = await storeOf(source).get<DocData>(`pickups/${id}`).catch(() => null);
    if (!now || now.open === true || toldPickups()[id] !== prints) continue;
    recordPrint(id, true, prints);
    recordPickup(id, null);
  }
}

/** Booth: whether a print waits that can be collected here. `on` is false when the cloud doesn't take part. */
export function usePickups({ ownerId, boothId, source }: LocalPairing, { mode }: BoothConfig): { on: boolean; waiting: boolean } {
  const [on, setOn] = useState(true);
  const [open, setOpen] = useState<Pickup[]>([]);
  useEffect(
    () =>
      follow<DocData>(
        source,
        'pickups',
        [['ownerId', ownerId], ['open', true]],
        (docs) => {
          setOn(true);
          const now = timeNow();
          const all = docs.map(toPickup);
          setOpen(all.filter((p) => p.until >= now));
          void forgetCollected(source, all);
          // Nobody came for these.
          for (const p of all) if (p.until < now) void storeOf(source).remove(`pickups/${p.id}`).catch(() => {});
        },
        (err) => setOn(problemOf(err) !== 'denied')
      ),
    [ownerId, source]
  );
  return { on, waiting: open.some((p) => pickupState(p, { boothId, mode }, 0) === 'ready') };
}

export type Owed = Pick<Pickup, 'id' | 'prints'> & { strip: string };
export type NoPickup = 'unknown' | 'used' | 'old' | 'elsewhere' | 'notOnline' | 'offline';

/** Booth: the print that a code is for. */
export async function findPickup({ ownerId, boothId, source }: LocalPairing, { mode }: BoothConfig, code: string): Promise<Owed | { no: NoPickup; at: number }> {
  const answer = await within(ANSWER_MS, storeOf(source).list<DocData>('pickups', [['ownerId', ownerId], ['code', code]])).catch(() => null);
  const now = timeNow();
  const found = (answer ?? []).map((raw) => {
    const pickup = toPickup(raw);
    return { ...pickup, state: pickupState(pickup, { boothId, mode }, now) };
  });
  const best = found.find((p) => p.state === 'ready') ?? found[0];
  if (best && best.state !== 'ready') return { no: best.state, at: best.at };
  // What this booth owes itself it knows without the cloud.
  const own = Object.entries(failedPrints()).find(([id]) => pickupCode(id) === code);
  if (!best && !own) return { no: answer ? 'unknown' : 'offline', at: 0 };
  const [id, prints] = best ? [best.id, best.prints] : own!;
  const strip = stripHere(id) || (await stripOnline(id));
  return strip ? { id, prints, strip } : { no: 'notOnline', at: 0 };
}

async function stripOnline(id: string): Promise<string> {
  const session = await within(ANSWER_MS, getPhotoSession(id)).catch(() => null);
  return session && hasPhotos(session) ? session.compositeUrl : '';
}

/** Booth: prints what is owed, once. The booth that takes it owes it from then on, until its printer has it. */
export async function printOwed(pairing: LocalPairing, config: BoothConfig, { id, prints, strip }: Owed): Promise<PrintResult | { ok: false; reason: PrintFailure | 'used' | 'offline' }> {
  const own = id in failedPrints();
  const { boothId } = pairing;
  let used = false;
  let answered = true;
  try {
    await within(
      ANSWER_MS,
      storeOf(pairing.source).change(`pickups/${id}`, (now) => {
        used = now !== null && now.open !== true;
        return now && !used ? { open: false, boothId, at: timeNow() } : null;
      })
    );
  } catch (err) {
    console.warn('Pickup not taken:', err);
    answered = false;
  }
  if (used) {
    recordPrint(id, true, prints);
    recordPickup(id, null);
    return { ok: false, reason: 'used' };
  }
  // Noted before the printer gets it. When the power goes now, the next start gives the guest the code back.
  recordPickup(id, 0);
  recordPrint(id, false, prints);
  // Without an answer nobody knows whether another booth has printed it. This booth's own guest still gets it.
  const printed: PrintResult | null = answered || own ? await printPicture({ daemonUrl: config.daemonUrl, printer: config.printerName, image: strip, copies: prints }) : null;
  if (printed?.ok) {
    recordPrint(id, true, prints);
    recordPickup(id, prints);
    recordJob(printed.jobId, id, prints);
    addSheets(boothId, printed.sheets);
  }
  tellPickups(pairing, config);
  return printed ?? { ok: false, reason: 'offline' };
}
