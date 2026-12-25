'use client';

import { formatClock, isUrgent } from '@/lib/booth/sessionClock';

/** Time left for this guest, in the corner every screen keeps free. */
export function SessionClock({ left, total }: { left: number; total: number }) {
  return (
    <div
      role="timer"
      aria-label={`${formatClock(left)} left`}
      className={`poster absolute top-8 right-8 z-40 h-12 min-w-24 px-4 rounded-full grid place-items-center text-[1.75rem] tabular-nums pointer-events-none ${
        isUrgent(left, total) ? 'bg-negative text-white' : 'bg-stage-3 text-stage-ink'
      }`}
    >
      {formatClock(left)}
    </div>
  );
}
