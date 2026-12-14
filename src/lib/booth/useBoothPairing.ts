'use client';

import { useEffect, useState } from 'react';
import { isPairingRevoked } from './pairing';
import { getLocalPairing, replaceCachedFields, setLocalPairing, touchBooth, watchBooth, type BoothDoc, type LocalPairing } from './repo';

export const HEARTBEAT_MS = 60_000;

/**
 * The booth's pairing. `undefined` while reading local storage, `null` when unpaired.
 * Watches the booth record and drops the pairing when the dashboard unpairs or deletes it.
 */
export function useBoothPairing() {
  const [pairing, setPairing] = useState<LocalPairing | null | undefined>(undefined);
  const [booth, setBooth] = useState<BoothDoc | null>(null);

  useEffect(() => {
    setPairing(getLocalPairing());
  }, []);

  useEffect(() => {
    if (!pairing) return;
    return watchBooth(pairing.boothId, pairing.source, (doc) => {
      if (isPairingRevoked(doc, pairing)) {
        setLocalPairing(null);
        replaceCachedFields(pairing.boothId, {});
        setBooth(null);
        setPairing(null);
        return;
      }
      setBooth(doc);
    });
  }, [pairing]);

  // Heartbeat for the dashboard's "online" count.
  useEffect(() => {
    if (!pairing) return;
    const beat = () => {
      if (navigator.onLine) touchBooth(pairing.boothId, pairing.source).catch(() => {});
    };
    beat();
    const id = setInterval(beat, HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [pairing]);

  return { pairing, booth, setPairing };
}
