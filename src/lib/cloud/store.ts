/**
 * Minimal document store used by booth, dashboard and gallery code.
 * Paths look like Firestore paths: "booths/abc", "users/u1/frames/f1".
 * This file has no Firebase import so tests and offline kiosks can use the
 * local implementation directly.
 */
export type DocData = Record<string, unknown>;
/** A field that equals a value, or a number that is at least or at most another one. Dots reach into nested fields. */
export type Where = [field: string, value: unknown] | [field: string, op: '>=' | '<=', n: number];
/** The documents with the highest numbers in a field, highest first. */
export interface Newest {
  by: string;
  limit: number;
}

export interface DocStore {
  readonly kind: 'firestore' | 'local';
  get<T = DocData>(path: string): Promise<T | null>;
  set(path: string, data: DocData, opts?: { merge?: boolean }): Promise<void>;
  /** Adds to a number of an existing document. The cloud does the sum, so two booths never overwrite each other. */
  add(path: string, field: string, n: number): Promise<void>;
  /**
   * Reads a document and merges what `next` makes of it, in one go: when two booths do this at once, the second
   * sees what the first has left. Null changes nothing. `next` can run more than once. Fails without a connection.
   */
  change(path: string, next: (now: DocData | null) => DocData | null): Promise<void>;
  remove(path: string): Promise<void>;
  list<T = DocData>(collection: string, where?: Where[], newest?: Newest): Promise<Array<T & { id: string }>>;
  /** How many documents match. The cloud sends only the number. `by` is the field that `list` sorts them by, so both use the same index. */
  count(collection: string, where: Where[], by: string): Promise<number>;
  /** `onDenied` fires when the cloud refuses the read, e.g. the booth is no longer bound to this device. */
  watch<T = DocData>(path: string, cb: (data: T | null) => void, onDenied?: () => void): () => void;
  /** Calls `cb` with the matching documents now and after every change to them. */
  watchList<T = DocData>(collection: string, where: Where[], cb: (docs: Array<T & { id: string }>) => void, onError?: (err: unknown) => void): () => void;
}

export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  keys(): string[];
}

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const fieldOf = (data: DocData, path: string) => path.split('.').reduce<unknown>((v, key) => (isPlainObject(v) ? v[key] : undefined), data);

export function matches(data: DocData, where: Where[]): boolean {
  return where.every((w) => {
    const v = fieldOf(data, w[0]);
    if (w.length === 2) return v === w[1];
    return typeof v === 'number' && (w[1] === '>=' ? v >= w[2] : v <= w[2]);
  });
}

/** Recursive merge with Firestore `{ merge: true }` semantics for plain maps. */
export function deepMerge(base: DocData, patch: DocData): DocData {
  const out: DocData = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    out[k] = isPlainObject(v) && isPlainObject(out[k]) ? deepMerge(out[k] as DocData, v) : v;
  }
  return out;
}

export function memoryKeyValue(): KeyValue {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    keys: () => [...m.keys()],
  };
}

export function browserKeyValue(): KeyValue | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  const ls = window.localStorage;
  return {
    getItem: (k) => ls.getItem(k),
    setItem: (k, v) => ls.setItem(k, v),
    removeItem: (k) => ls.removeItem(k),
    keys: () => Object.keys(ls),
  };
}

const PREFIX = 'quickpic_store:';

export function createLocalStore(kv: KeyValue = browserKeyValue() ?? memoryKeyValue()): DocStore {
  const listeners = new Map<string, Set<(d: DocData | null) => void>>();
  const listListeners = new Set<{ collection: string; run: () => void }>();
  const read = (path: string): DocData | null => {
    const raw = kv.getItem(PREFIX + path);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as DocData;
    } catch {
      return null;
    }
  };
  const emit = (path: string) => {
    const data = read(path);
    listeners.get(path)?.forEach((cb) => cb(data));
    const parent = path.slice(0, path.lastIndexOf('/'));
    listListeners.forEach((l) => l.collection === parent && l.run());
  };
  const listNow = <T>(collection: string, where: Where[]) => {
    const base = PREFIX + collection + '/';
    const out: Array<T & { id: string }> = [];
    for (const key of kv.keys()) {
      if (!key.startsWith(base)) continue;
      const id = key.slice(base.length);
      if (id.includes('/')) continue;
      const data = read(collection + '/' + id);
      if (data && matches(data, where)) out.push({ ...(data as T), id });
    }
    return out;
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key && e.key.startsWith(PREFIX)) emit(e.key.slice(PREFIX.length));
    });
  }

  return {
    kind: 'local',
    async get<T>(path: string) {
      return read(path) as T | null;
    },
    async set(path, data, opts) {
      const next = opts?.merge ? deepMerge(read(path) ?? {}, data) : data;
      kv.setItem(PREFIX + path, JSON.stringify(next));
      emit(path);
    },
    async add(path, field, n) {
      const data = read(path);
      if (!data) return;
      kv.setItem(PREFIX + path, JSON.stringify({ ...data, [field]: (Number(data[field]) || 0) + n }));
      emit(path);
    },
    async change(path, next) {
      const now = read(path);
      const change = next(now);
      if (!change) return;
      kv.setItem(PREFIX + path, JSON.stringify(deepMerge(now ?? {}, change)));
      emit(path);
    },
    async remove(path) {
      kv.removeItem(PREFIX + path);
      emit(path);
    },
    async list<T>(collection: string, where: Where[] = [], newest?: Newest) {
      const found = listNow<T>(collection, where);
      if (!newest) return found;
      const at = (doc: DocData) => fieldOf(doc, newest.by) as number;
      return found
        .filter((doc) => typeof at(doc) === 'number')
        .sort((a, b) => at(b) - at(a))
        .slice(0, newest.limit);
    },
    async count(collection, where) {
      return listNow(collection, where).length;
    },
    watch<T>(path: string, cb: (d: T | null) => void) {
      const set = listeners.get(path) ?? new Set();
      const fn = cb as (d: DocData | null) => void;
      set.add(fn);
      listeners.set(path, set);
      queueMicrotask(() => fn(read(path)));
      return () => set.delete(fn);
    },
    watchList<T>(collection: string, where: Where[], cb: (docs: Array<T & { id: string }>) => void) {
      const entry = { collection, run: () => cb(listNow<T>(collection, where)) };
      listListeners.add(entry);
      queueMicrotask(() => listListeners.has(entry) && entry.run());
      return () => void listListeners.delete(entry);
    },
  };
}
