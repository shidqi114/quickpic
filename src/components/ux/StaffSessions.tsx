'use client';

import React, { useMemo } from 'react';
import { ArrowLeft } from 'lucide-react';
import { getLocalSessions } from '@/lib/firebase';

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** Today's sessions on this booth. */
export function StaffSessions({ onBack }: { onBack: () => void }) {
  const sessions = useMemo(() => {
    const from = startOfToday();
    return Object.values(getLocalSessions())
      .filter((s) => s.createdAt >= from)
      .sort((a, b) => b.createdAt - a.createdAt);
  }, []);

  return (
    <div className="fixed inset-0 z-[100] bg-stage text-stage-ink font-display flex flex-col select-none">
      <div className="flex items-center gap-4 p-6 border-b border-stage-line">
        <button type="button" onClick={onBack} aria-label="Back" className="w-12 h-12 rounded border border-stage-line flex items-center justify-center cursor-pointer hover:bg-stage-2">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h2 className="text-[28px] font-semibold">Today</h2>
        <span className="text-stage-muted text-[18px]">{sessions.length}</span>
      </div>
      {sessions.length === 0 ? (
        <p className="m-auto text-stage-muted text-[20px]">No sessions yet</p>
      ) : (
        <ul className="flex-1 overflow-y-auto p-6 grid grid-cols-2 md:grid-cols-4 gap-4 content-start">
          {sessions.map((s) => (
            <li key={s.id} className="rounded border border-stage-line bg-stage-2 overflow-hidden">
              {s.compositeUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.compositeUrl} alt="" className="w-full aspect-[2/3] object-cover bg-stage-3" />
              ) : (
                <div className="w-full aspect-[2/3] bg-stage-3" />
              )}
              <div className="px-3 py-2 text-[16px] text-stage-muted">
                {new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
