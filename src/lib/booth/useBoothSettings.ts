'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { mergeFields, pendingFields, stampFields, toConfig, type BoothConfig, type BoothField, type FieldMap } from './settings';
import { getBooth, pushBoothFields, readCachedFields, replaceCachedFields, type BoothDoc, type LocalPairing } from './repo';

/**
 * The running booth's settings. Starts from the offline cache, merges the cloud
 * copy field by field (newest wins), holds cloud changes while a guest session
 * runs, and pushes local edits whenever the cloud is reachable.
 */
export function useBoothSettings(pairing: LocalPairing, booth: BoothDoc | null, inSession: boolean) {
  const id = pairing.boothId;
  const [fields, setFields] = useState<FieldMap>(() => readCachedFields(id));
  const [held, setHeld] = useState<FieldMap | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [offline, setOffline] = useState(false);
  const fieldsRef = useRef(fields);
  fieldsRef.current = fields;

  const commit = useCallback(
    (next: FieldMap) => {
      // Two changes can come before the next render, and the second must not undo the first.
      fieldsRef.current = next;
      replaceCachedFields(id, next);
      setFields(next);
    },
    [id]
  );

  const push = useCallback(
    async (local: FieldMap, remote: FieldMap) => {
      const pending = pendingFields(local, remote);
      if (!Object.keys(pending).length) return;
      try {
        await pushBoothFields(id, pairing.source, pending);
        setOffline(false);
      } catch {
        setOffline(true);
      }
    },
    [id, pairing.source]
  );

  // Cloud copy changed.
  useEffect(() => {
    if (!booth) return;
    const remote = booth.fields ?? {};
    if (inSession) {
      setHeld(remote);
      return;
    }
    const merged = mergeFields(fieldsRef.current, remote);
    commit(merged);
    setHeld(null);
    setLastSyncedAt(Date.now());
    void push(merged, remote);
  }, [booth, inSession, commit, push]);

  const update = useCallback(
    <K extends BoothField>(key: K, value: BoothConfig[K]) => {
      const next = { ...fieldsRef.current, ...stampFields({ [key]: value }, fieldsRef.current) };
      commit(next);
      // Until the cloud's copy is known nothing is sent: the effect above does it once it is.
      if (booth) void push(next, booth.fields ?? {});
    },
    [booth, commit, push]
  );

  const sync = useCallback(async () => {
    setSyncing(true);
    try {
      const doc = await getBooth(id, pairing.source);
      const remote = doc?.fields ?? {};
      const merged = mergeFields(fieldsRef.current, remote);
      commit(merged);
      await push(merged, remote);
      setHeld(null);
      setLastSyncedAt(Date.now());
      setOffline(false);
    } catch {
      setOffline(true);
    } finally {
      setSyncing(false);
    }
  }, [id, pairing.source, commit, push]);

  // During a session nothing is applied: the effect above catches up when it ends.
  useEffect(() => {
    if (inSession) return;
    const onOnline = () => void sync();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [sync, inSession]);

  const config = useMemo(() => toConfig(fields), [fields]);
  // Before that `config` holds the standard settings, in which a session is free.
  const known = lastSyncedAt !== null || Object.keys(fields).length > 0;
  return { config, known, fields, update, sync, syncing, lastSyncedAt, offline, hasHeld: !!held };
}
