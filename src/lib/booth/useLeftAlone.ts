'use client';

import { useEffect, useRef, useState } from 'react';
import { secondsLeft } from './sessionClock';

/** How long a screen without a session clock waits for a touch. A guest may need this long to pay on their phone. */
export const WAIT_SECONDS = 300;
/** The end of the wait is shown, so nobody is surprised. */
const SHOWN_SECONDS = 30;

/** Calls `onLeft` when nobody touches the booth for `wait` seconds. Answers the seconds left once they are few. */
export function useLeftAlone(watching: boolean, onLeft: () => void, wait = WAIT_SECONDS): number | null {
  const [left, setLeft] = useState(wait);
  const leave = useRef(onLeft);
  useEffect(() => {
    leave.current = onLeft;
  });
  useEffect(() => {
    if (!watching) return;
    let touched = performance.now();
    const look = () => {
      const now = secondsLeft(touched, wait);
      setLeft(now);
      if (now === 0) leave.current();
    };
    const touch = () => {
      touched = performance.now();
      look();
    };
    const id = setInterval(look, 1000);
    window.addEventListener('pointerdown', touch, true);
    window.addEventListener('keydown', touch, true);
    return () => {
      clearInterval(id);
      window.removeEventListener('pointerdown', touch, true);
      window.removeEventListener('keydown', touch, true);
      setLeft(wait);
    };
  }, [watching, wait]);
  return watching && left <= SHOWN_SECONDS ? left : null;
}
