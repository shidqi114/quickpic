// Reads values out of records that another program wrote. One of the wrong kind counts as missing.
// Pure module: unit tests import it directly.

export type Raw = Record<string, unknown>;
/** A record with its name in the store. */
export type RawDoc = Raw & { id: string };

export const isMap = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
export const mapIn = (v: unknown): Raw => (isMap(v) ? v : {});
export const textIn = (v: unknown): string => (typeof v === 'string' ? v : '');
export const numberIn = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
/** A moment in milliseconds, one that a calendar can show. */
export const timeIn = (v: unknown): number => (Math.abs(numberIn(v)) <= 8.64e15 ? numberIn(v) : 0);
/** How many, or how much money: never below 0. */
export const countIn = (v: unknown): number => Math.max(0, numberIn(v));
/** Every item, read by `read`, in its place. */
export const listIn = <T>(v: unknown, read: (item: unknown) => T): T[] => (Array.isArray(v) ? v.map(read) : []);
export const textsIn = (v: unknown): string[] => listIn(v, textIn).filter(Boolean);
