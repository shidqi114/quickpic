'use client';

import { useEffect, useRef } from 'react';
import { timeNow } from '@/lib/clock';
import { fetchPrinterStatus } from '@/lib/hardware/daemon-client';
import { sameHealth, type BoothHealth, type HardwareTrouble } from './health';
import { repeat } from './repeat';
import { reportHealth, type BoothDoc, type LocalPairing } from './repo';
import { waitingIds } from './waiting';
import type { BoothConfig } from './settings';

const POLL_MS = 60_000;

/**
 * Booth: tells the dashboard about the hardware and waiting uploads, when either changes.
 * Looks again when `free` changes: a guest may have used the last paper, and staff may have fixed something.
 */
export function useBoothHealth(pairing: LocalPairing | null, booth: BoothDoc | null, config: BoothConfig, trouble: HardwareTrouble | undefined, free: boolean) {
  const { daemonUrl, printEnabled, printerName } = config;
  const last = useRef<BoothHealth | undefined>(undefined);
  const saved = useRef<BoothHealth | undefined>(undefined);
  saved.current = booth?.health;
  const ready = Boolean(booth);

  useEffect(() => {
    if (!pairing || !ready) return;
    last.current = undefined;
    let alive = true;
    const stop = repeat(POLL_MS, async () => {
      const printer = printEnabled ? (await fetchPrinterStatus(daemonUrl, printerName)).state : 'off';
      const now: BoothHealth = { printer, uploads: (await waitingIds()).length, ...(trouble ? { trouble } : {}), at: timeNow() };
      if (!alive || !navigator.onLine || sameHealth(last.current ?? saved.current, now)) return;
      await reportHealth(pairing.boothId, pairing.source, now);
      last.current = now;
    });
    return () => {
      alive = false;
      stop();
    };
  }, [pairing, ready, daemonUrl, printEnabled, printerName, trouble, free]);
}
