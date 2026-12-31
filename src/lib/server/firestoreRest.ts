// Firestore over its web address, for the server: it holds no key of its own, so the rules decide what it may read.
import type { Raw } from '@/lib/clean';

const root = () => `https://firestore.googleapis.com/v1/projects/${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || ''}/databases/(default)/documents`;

/** Firestore's way of writing a value down. */
interface Value {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  arrayValue?: { values?: Value[] };
  mapValue?: { fields?: Fields };
}
type Fields = Record<string, Value>;

const plain = (v: Value): unknown => {
  if (v.arrayValue) return (v.arrayValue.values ?? []).map(plain);
  if (v.mapValue) return record(v.mapValue.fields);
  return v.integerValue !== undefined ? Number(v.integerValue) : (v.stringValue ?? v.booleanValue ?? v.doubleValue);
};
const record = (fields: Fields = {}): Raw => Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, plain(value)]));

/** Firestore gave no usable answer: out of reach, or the day's free reads are used up. */
export class NoAnswer extends Error {
  constructor(readonly status: number) {
    super(`Firestore answered ${status}`);
  }
}

/** Reads a record as whoever `token` belongs to, or as a visitor. Null when it isn't there: the rules refuse a missing one like a forbidden one. */
export async function readRecord(path: string, { token, signal }: { token?: string; signal?: AbortSignal }): Promise<Raw | null> {
  const res = await fetch(`${root()}/${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: 'no-store', signal });
  if (res.status === 403 || res.status === 404) return null;
  if (!res.ok) throw new NoAnswer(res.status);
  return record(((await res.json()) as { fields?: Fields }).fields);
}

/** Runs a query as a visitor who isn't signed in. */
export async function publicQuery(structuredQuery: object): Promise<Array<Raw & { id: string }>> {
  const res = await fetch(`${root()}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery }), cache: 'no-store' });
  if (!res.ok) throw new NoAnswer(res.status);
  const rows = (await res.json()) as Array<{ document?: { name: string; fields?: Fields } }>;
  return rows.flatMap(({ document: d }) => (d ? [{ ...record(d.fields), id: d.name.slice(d.name.lastIndexOf('/') + 1) }] : []));
}
