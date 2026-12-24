'use client';

import { useEffect, useState } from 'react';
import { isPairingRevoked } from './pairing';
import { repeat } from './repeat';
import { getLocalPairing, replaceCachedFields, setLocalPairing, touchBooth, watchBooth, type BoothDoc, type LocalPairing } from './repo';

const HEARTBEAT_MS = 60_000;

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
    const drop = () => {
      setLocalPairing(null);
      replaceCachedFields(pairing.boothId, {});
      setBooth(null);
      setPairing(null);
    };
    return watchBooth(
      pairing.boothId,
      pairing.source,
      (doc) => {
        if (isPairingRevoked(doc, pairing)) return drop();
        setBooth(doc);
      },
      // The cloud no longer lets this device read the booth: it was unpaired or never bound.
      drop
    );
  }, [pairing]);

  // Heartbeat for the dashboard's "online" count.
  useEffect(() => {
    if (!pairing) return;
    return repeat(HEARTBEAT_MS, async () => {
      if (navigator.onLine) await touchBooth(pairing.boothId, pairing.source);
    });
  }, [pairing]);

  return { pairing, booth, setPairing };
}
