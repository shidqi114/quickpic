// A computer asks to become a photobox. Which one it becomes is often clear, and then nobody is asked.
// No Firebase or `@/` imports: unit tests load this file directly.
import { isMap, textIn, timeIn } from '../clean.ts';
import { boothStatus, PAIRING_TTL_MS, type BoothDoc } from '../booth/pairing.ts';
import { isOnline } from './stats.ts';

/** Who asks: the app on this same computer, which waits at a port, or a photobox whose QR code was scanned. */
export type Asker = { port: number; state: string } | { request: string };

/** Reads who asks from the page's address, as electron/browser-pairing.js and the pairing screen write it. */
export function askerIn(hash: string): Asker | null {
  const given = new URLSearchParams(hash.replace(/^#/, ''));
  const [port, state, request] = ['port', 'state', 'ask'].map((key) => given.get(key) ?? '');
  if (/^\d{4,5}$/.test(port) && Number(port) < 65_536 && /^[0-9a-f]{32}$/.test(state)) return { port: Number(port), state };
  return /^[A-Za-z0-9]{20}$/.test(request) ? { request } : null;
}

/** Where the app on this computer waits for the code. */
export const appAddress = (port: number, path = '/') => `http://127.0.0.1:${port}${path}`;

interface Note {
  boothId: string;
  at: number;
}

/** What this browser remembers of earlier pairing. */
export interface PairMemory {
  /** The photobox that this computer became. */
  here?: Note;
  /** The photobox whose code somebody looked at. */
  wanted?: Note;
}

const DAY_MS = 86_400_000;
const FRESH: Array<keyof PairMemory> = ['here', 'wanted'];
const MEMORY = 'quickpic_pairing_memory';

export function readPairMemory(): PairMemory {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(MEMORY) ?? '');
    return Object.fromEntries(FRESH.flatMap((key) => (isMap(raw) && isMap(raw[key]) ? [[key, { boothId: textIn(raw[key].boothId), at: timeIn(raw[key].at) }]] : [])));
  } catch {
    return {};
  }
}

export function rememberPairing(key: keyof PairMemory, note: Note) {
  try {
    localStorage.setItem(MEMORY, JSON.stringify({ ...readPairMemory(), [key]: note }));
  } catch {
    // Then it asks the next time.
  }
}

type Row = BoothDoc & { id: string };

/** The photobox to pair without a question, 'new' for one that doesn't exist yet, or null when only a person can tell. */
export function photoboxFor<B extends Row>(booths: B[], { here, wanted }: PairMemory, now: number): B | 'new' | null {
  // This computer was one before, and QuickPic was installed again. Unless another computer took its place since.
  const before = booths.find((b) => b.id === here?.boothId);
  if (before && here && (before.pairedAt ?? 0) <= here.at + PAIRING_TTL_MS) return before;
  const asked = booths.find((b) => b.id === wanted?.boothId);
  if (asked && wanted && boothStatus(asked) !== 'paired' && now - wanted.at < DAY_MS) return asked;
  // One that is running has a computer already.
  const idle = booths.filter((b) => boothStatus(b) !== 'paired' || !isOnline(b.lastSeenAt, now));
  if (!idle.length) return 'new';
  return idle.length === 1 && boothStatus(idle[0]) === 'waiting' ? idle[0] : null;
}

/** "Photobox 3", or the next number that is free. */
export function nextName(booths: Array<{ name: string }>): string {
  const taken = new Set(booths.map((b) => b.name.trim().toLowerCase()));
  let n = booths.length + 1;
  while (taken.has(`photobox ${n}`)) n += 1;
  return `Photobox ${n}`;
}
