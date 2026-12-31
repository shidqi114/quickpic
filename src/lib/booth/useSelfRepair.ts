'use client';

import { useEffect, useRef, useState } from 'react';
import { hardwareFixes, runQuietly, type BoothNow } from './fixes';
import { repeat } from './repeat';
import { SelfRepair } from './troubleshoot';

const LOOK_MS = 60_000;

/** While nobody uses the booth, it starts a camera, printer or service that hangs again by itself. */
export function useSelfRepair(booth: BoothNow, idle: boolean) {
  const [plan] = useState(() => new SelfRepair());
  const latest = useRef(booth);
  useEffect(() => {
    latest.current = booth;
  });

  useEffect(() => {
    if (!idle) return;
    let free = true;
    const stop = repeat(LOOK_MS, async () => {
      for (const fix of plan.due(await hardwareFixes(latest.current), performance.now())) {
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
}
