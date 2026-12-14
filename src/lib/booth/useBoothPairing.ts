'use client';

import { useEffect, useState } from 'react';
import { isPairingRevoked } from './pairing';
import { getLocalPairing, replaceCachedFields, setLocalPairing, watchBooth, type BoothDoc, type LocalPairing } from './repo';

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

  return { pairing, booth, setPairing };
}
