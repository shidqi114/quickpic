'use client';

import { useEffect, useRef } from 'react';
import { fetchPrinterStatus } from '@/lib/hardware/daemon-client';
import { sameHealth, type BoothHealth } from './health';
import { repeat } from './repeat';
import { reportHealth, type BoothDoc, type LocalPairing } from './repo';
import { parseQueue, UPLOAD_QUEUE_KEY } from './uploadQueue';
import type { BoothConfig } from './settings';

const POLL_MS = 60_000;

/** Booth: tells the dashboard about the printer and waiting uploads, when either changes. */
export function useBoothHealth(pairing: LocalPairing | null, booth: BoothDoc | null, config: BoothConfig) {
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
      const now: BoothHealth = { printer, uploads: parseQueue(localStorage.getItem(UPLOAD_QUEUE_KEY)).length, at: Date.now() };
      if (!alive || !navigator.onLine || sameHealth(last.current ?? saved.current, now)) return;
      await reportHealth(pairing.boothId, pairing.source, now);
      last.current = now;
    });
    return () => {
      alive = false;
      stop();
    };
  }, [pairing, ready, daemonUrl, printEnabled, printerName]);
}
