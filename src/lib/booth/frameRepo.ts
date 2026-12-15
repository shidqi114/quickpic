import { useEffect, useState } from 'react';
import { localStore, storeOf, stripUndefined, withFallback } from '@/lib/cloud';
import { toOwnerFrame, type OwnerFrame } from './customFrames';
import type { LocalPairing } from './pairing';

const cacheKey = (ownerId: string) => `quickpic_frames_${ownerId}`;

function readCache(ownerId: string): OwnerFrame[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(cacheKey(ownerId)) || '[]') as OwnerFrame[];
  } catch {
    return [];
  }
}

function writeCache(ownerId: string, frames: OwnerFrame[]) {
  try {
    localStorage.setItem(cacheKey(ownerId), JSON.stringify(frames));
  } catch {
    // quota: the booth reads from the store next time
  }
}

function parse(docs: Array<Record<string, unknown> & { id: string }>): OwnerFrame[] {
  return docs.map(toOwnerFrame).filter((f): f is OwnerFrame => Boolean(f));
}

/** Dashboard: the owner's frames from the cloud, or this device's store when the cloud is unavailable. */
export async function listFrames(ownerId: string): Promise<OwnerFrame[]> {
  const { result } = await withFallback((s) => s.list<Record<string, unknown>>('frames', [['ownerId', ownerId]]));
  return parse(result);
}

export async function saveFrame(frame: OwnerFrame) {
  const data = stripUndefined({ ...frame, updatedAt: Date.now() } as unknown as Record<string, unknown>);
  delete data.id;
  await withFallback((s) => s.set(`frames/${frame.id}`, data));
}

export async function deleteFrame(id: string) {
  await withFallback((s) => s.remove(`frames/${id}`));
}

export async function listGroups(ownerId: string): Promise<string[]> {
  const { result } = await withFallback((s) => s.get<{ names?: string[] }>(`frameGroups/${ownerId}`));
  return Array.isArray(result?.names) ? result.names.filter((n) => typeof n === 'string') : [];
}

export async function saveGroups(ownerId: string, names: string[]) {
  await withFallback((s) => s.set(`frameGroups/${ownerId}`, { names }));
}

/** Booth: the owner's frames, cached for offline starts. */
export async function loadBoothFrames(pairing: LocalPairing): Promise<OwnerFrame[]> {
  const stores = pairing.source === 'firestore' ? [storeOf('firestore'), localStore()] : [localStore()];
  for (const s of stores) {
    try {
      const frames = parse(await s.list<Record<string, unknown>>('frames', [['ownerId', pairing.ownerId]]));
      writeCache(pairing.ownerId, frames);
      return frames;
    } catch (err) {
      console.warn('Frame list failed', err);
    }
  }
  return readCache(pairing.ownerId);
}

/** Booth: owner frames, refreshed every few minutes and whenever the booth returns to its start screen. */
export function useOwnerFrames(pairing: LocalPairing, idle: boolean): OwnerFrame[] {
  const [frames, setFrames] = useState<OwnerFrame[]>(() => readCache(pairing.ownerId));
  useEffect(() => {
    if (!idle) return;
    let live = true;
    const load = () => void loadBoothFrames(pairing).then((f) => live && setFrames(f));
    load();
    const t = setInterval(load, 5 * 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [pairing, idle]);
  return frames;
}
