'use client';

import { Clock } from 'lucide-react';
import { formatClock, isUrgent } from '@/lib/booth/sessionClock';

export function SessionClock({ left, total }: { left: number; total: number }) {
  const urgent = isUrgent(left, total);
  return (
    <div
      role="timer"
      aria-label={`${formatClock(left)} left`}
      className={`fixed top-4 left-1/2 -translate-x-1/2 z-40 h-11 px-4 rounded flex items-center gap-2 font-display text-[20px] font-medium tabular-nums pointer-events-none ${
        urgent ? 'bg-negative text-white' : 'bg-stage/80 text-stage-ink border border-stage-line backdrop-blur-sm'
      }`}
    >
      <Clock className="w-4 h-4" />
      {formatClock(left)}
    </div>
  );
}
