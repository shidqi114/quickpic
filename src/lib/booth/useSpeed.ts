'use client';

import { useCallback, useEffect, useRef } from 'react';
import { painted, stopwatch, watchTaps, type Spot } from '@/lib/perf';

type Wait = Extract<Spot, 'photo' | 'qr'>;

/**
 * Times what guests wait for: every tap, a photo after the shutter, and the QR code after their last
 * tap. Call the answer when a wait begins; it ends when `photos` changes, or the QR code is shown.
 * Troubleshoot tells staff when the booth is slow.
 */
export function useSpeed(photos: unknown, qrShown: boolean): (wait: Wait) => void {
  const running = useRef<Partial<Record<Wait, () => void>>>({});
  const end = (wait: Wait) => {
    const stop = running.current[wait];
    delete running.current[wait];
    if (stop) painted(stop);
  };

  useEffect(watchTaps, []);
  useEffect(() => end('photo'), [photos]);
  useEffect(() => {
    if (qrShown) end('qr');
  }, [qrShown]);

  return useCallback((wait) => {
    running.current[wait] = stopwatch(wait);
  }, []);
}
