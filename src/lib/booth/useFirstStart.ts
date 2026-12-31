'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { fetchPrinterStatus } from '@/lib/hardware/daemon-client';
import { electron } from './electron';
import { isThere } from './firstStart';
import { repeat } from './repeat';

/** Set while a photobox that was set up without a printer waits for one. */
const NO_PRINTER_YET = 'quickpic_no_printer_yet';
const LOOK_MS = 60_000;

/** Whether QuickPic was just installed on this computer and still has to look over the booth. Null until that is known. */
export function useFirstStart(): [boolean | null, (prints: boolean) => void] {
  const [settingUp, setSettingUp] = useState<boolean | null>(() => (electron()?.isSettingUp ? null : false));
  useEffect(() => void electron()?.isSettingUp?.().then(setSettingUp, () => setSettingUp(false)), []);
  const done = (prints: boolean) => {
    if (!prints) localStorage.setItem(NO_PRINTER_YET, '1');
    void electron()?.setupDone?.();
    setSettingUp(false);
  };
  return [settingUp, done];
}

/**
 * A photobox that was set up without a printer starts to print as soon as one is plugged in. Not once somebody has
 * chosen whether it prints (`chosen`), and never on a photobox from before there was a first start.
 */
export function useLatePrinter(daemonUrl: string, chosen: boolean, free: boolean, onPrinter: () => void) {
  const found = useEffectEvent(onPrinter);
  useEffect(() => {
    if (chosen || !free || localStorage.getItem(NO_PRINTER_YET) === null) return;
    return repeat(LOOK_MS, async () => {
      if (!isThere((await fetchPrinterStatus(daemonUrl)).state)) return;
      localStorage.removeItem(NO_PRINTER_YET);
      found();
    });
  }, [daemonUrl, chosen, free]);
}
