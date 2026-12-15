'use client';

import { useEffect, useState } from 'react';
import { canInstallUpdate, electron, type UpdateCheck } from './electron';

/** How long the welcome screen sits untouched before a downloaded update installs. */
const IDLE_MS = 60_000;

/**
 * Follows the desktop app's update state and installs a downloaded update once
 * the booth is between sessions. A guest starting a session cancels the wait.
 */
export function useBoothUpdate(step: string, staffOpen: boolean): UpdateCheck | null {
  const [update, setUpdate] = useState<UpdateCheck | null>(null);

  useEffect(() => electron()?.onUpdate?.(setUpdate), []);

  const ready = canInstallUpdate(update, step, staffOpen);
  useEffect(() => {
    const bridge = electron();
    if (!ready || !bridge?.installUpdate) return;
    const timer = setTimeout(() => void bridge.installUpdate?.(), IDLE_MS);
    return () => clearTimeout(timer);
  }, [ready]);

  return update;
}
