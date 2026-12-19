/**
 * Minimal document store used by booth, dashboard and gallery code.
 * Paths look like Firestore paths: "booths/abc", "users/u1/frames/f1".
 * This file has no Firebase import so tests and offline kiosks can use the
 * local implementation directly.
 */
export type DocData = Record<string, unknown>;
export type Where = [field: string, value: unknown];

export interface DocStore {
  readonly kind: 'firestore' | 'local';
  get<T = DocData>(path: string): Promise<T | null>;
  set(path: string, data: DocData, opts?: { merge?: boolean }): Promise<void>;
  remove(path: string): Promise<void>;
  list<T = DocData>(collection: string, where?: Where[]): Promise<Array<T & { id: string }>>;
  /** `onDenied` fires when the cloud refuses the read, e.g. the booth is no longer bound to this device. */
  watch<T = DocData>(path: string, cb: (data: T | null) => void, onDenied?: () => void): () => void;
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
    async remove(path) {
      kv.removeItem(PREFIX + path);
      emit(path);
    },
    async list<T>(collection: string, where: Where[] = []) {
      const base = PREFIX + collection + '/';
      const out: Array<T & { id: string }> = [];
      for (const key of kv.keys()) {
        if (!key.startsWith(base)) continue;
        const id = key.slice(base.length);
        if (id.includes('/')) continue;
        const data = read(collection + '/' + id);
        if (!data) continue;
        if (where.every(([f, v]) => data[f] === v)) out.push({ ...(data as T), id });
      }
      return out;
    },
    watch<T>(path: string, cb: (d: T | null) => void) {
      const set = listeners.get(path) ?? new Set();
      const fn = cb as (d: DocData | null) => void;
      set.add(fn);
      listeners.set(path, set);
      queueMicrotask(() => fn(read(path)));
      return () => set.delete(fn);
    },
  };
}
