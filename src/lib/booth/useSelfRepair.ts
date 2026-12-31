'use client';

import { useEffect, useRef, useState } from 'react';
import { hardwareChecks, runQuietly, type BoothNow } from './fixes';
import { troubleIn, type HardwareTrouble } from './health';
import { repeat } from './repeat';
import { autoFixes } from './checks';
import { SelfRepair } from './troubleshoot';

const LOOK_MS = 60_000;

/**
 * While nobody uses the booth, it starts a camera, printer or service that hangs again by itself.
 * Tells what is wrong for more than a moment, for the dashboard.
 */
export function useSelfRepair(booth: BoothNow, idle: boolean): HardwareTrouble | undefined {
  const [trouble, setTrouble] = useState<HardwareTrouble | undefined>();
  const before = useRef<HardwareTrouble | undefined>(undefined);
  const [plan] = useState(() => new SelfRepair());
  const latest = useRef(booth);
  useEffect(() => {
    latest.current = booth;
  });

  useEffect(() => {
    if (!idle) return;
    let free = true;
    const stop = repeat(LOOK_MS, async () => {
      const checks = await hardwareChecks(latest.current);
      const found = troubleIn(checks);
      if (!found || found === before.current) setTrouble(found);
      before.current = found;
      for (const fix of plan.due(autoFixes(checks), performance.now())) {
        if (!free) return;
        console.warn('[Troubleshoot] By itself:', fix);
        await runQuietly(fix, latest.current).catch((err) => console.warn('Fix failed:', fix, err));
      }
    });
    return () => {
      free = false;
      stop();
    };
  }, [idle, plan]);
  return trouble;
}
