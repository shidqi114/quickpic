/**
 * Who gets the booth. The server hands its page only to a computer with a pass, and gives one to a
 * computer that it knows as a paired photobox. Everybody else gets the pairing screen.
 * Pure module: unit tests import it directly.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export const PASS_COOKIE = 'quickpic_pass';

const DAY_MS = 86_400_000;
/** A booth asks for a new one every day, so this is how long it can go without an answer. */
export const PASS_MS = 30 * DAY_MS;
/** For when nobody can say whether the booth is still paired. */
export const SHORT_PASS_MS = DAY_MS;

/** Signs with a key of its own, made from a secret that the server has anyway. */
const sign = (text: string, secret: string) =>
  createHmac('sha256', createHmac('sha256', secret).update('quickpic booth pass').digest()).update(text).digest();

export const writePass = (until: number, secret: string) => `${until}.${sign(String(until), secret).toString('base64url')}`;

/** Until when a pass counts: 0 for one that this server didn't write, and a time gone by for one that has run out. */
export function readPass(pass: string | undefined, secret: string): number {
  const [, until, mark] = /^(\d{1,15})\.([\w-]{43})$/.exec(pass ?? '') ?? [];
  return until && timingSafeEqual(Buffer.from(mark, 'base64url'), sign(until, secret)) ? Number(until) : 0;
}

/** Without a secret there is nothing to sign with, and the booth is open to everybody. */
export const mayLoadBooth = (pass: string | undefined, secret: string | undefined, now: number) => !secret || readPass(pass, secret) > now;

/**
 * How long a computer's next pass counts; 0 for none. `paired` is undefined when the cloud gave no answer.
 * A computer that had a pass before, or that signed in before today, then goes on for a day: a venue
 * must not stand still because the day's free reads are used up.
 */
export function passTime(paired: boolean | undefined, hadOne: boolean, signedInAt: number, now: number): number {
  if (paired !== undefined) return paired ? PASS_MS : 0;
  return hadOne || now - signedInAt > DAY_MS ? SHORT_PASS_MS : 0;
}
