'use client';

import { useCallback, useEffect, useState } from 'react';
import { isPairingRevoked } from './pairing';
import { repeat } from './repeat';
import { getLocalPairing, replaceCachedFields, setLocalPairing, touchBooth, watchBooth, type BoothDoc, type LocalPairing } from './repo';

const HEARTBEAT_MS = 60_000;

/**
 * The booth's pairing. `undefined` while reading local storage, `null` when unpaired.
 * `revoked` once the dashboard has unpaired or deleted the booth; `leave` then drops the pairing.
 */
export function useBoothPairing() {
  const [pairing, setPairing] = useState<LocalPairing | null | undefined>(undefined);
  const [booth, setBooth] = useState<BoothDoc | null>(null);
  const [revoked, setRevoked] = useState(false);

  useEffect(() => {
    setPairing(getLocalPairing());
  }, []);

  useEffect(() => {
    if (!pairing) return;
    // The cloud refuses a device that was unpaired or never bound.
    const drop = () => setRevoked(true);
    return watchBooth(
      pairing.boothId,
      pairing.source,
      (doc) => {
        if (isPairingRevoked(doc, pairing)) return drop();
        setRevoked(false);
        setBooth(doc);
      },
      drop
    );
  }, [pairing]);

  // Heartbeat for the dashboard's "online" count.
  useEffect(() => {
    if (!pairing || revoked) return;
    return repeat(HEARTBEAT_MS, async () => {
      if (navigator.onLine) await touchBooth(pairing.boothId, pairing.source);
    });
  }, [pairing, revoked]);

  const leave = useCallback(() => {
    if (pairing) replaceCachedFields(pairing.boothId, {});
    setLocalPairing(null);
    setBooth(null);
    setRevoked(false);
    setPairing(null);
  }, [pairing]);

  return { pairing, booth, revoked, leave, setPairing };
}
