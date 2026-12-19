'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Delete, Settings, Images, Download, LogOut, X, RefreshCw, Loader2 } from 'lucide-react';
import { electron, type UpdateCheck } from '@/lib/booth/electron';
import { NO_LOCK, afterMiss, lockedFor, readLock, writeLock } from '@/lib/booth/pinLock';
import { matchStaff, PIN_LENGTH, type StaffMember } from '@/lib/booth/staff';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

/** Invisible top-left target that opens the staff PIN. */
export function StaffCorner({ onOpen }: { onOpen: () => void }) {
  return <button type="button" aria-label="Staff" onClick={onOpen} className="block w-20 h-20 cursor-default" />;
}

/**
 * PIN keypad. With staff set up it takes any member's 6-digit PIN (`needBypass`: only those who may skip
 * payment). With none, the booth's own PIN still works. A wrong PIN shakes and clears.
 */
export function StaffPinPad({
  pin: boothPin,
  staff = [],
  needBypass = false,
  onSuccess,
  onCancel,
}: {
  pin: string;
  staff?: StaffMember[];
  needBypass?: boolean;
  onSuccess: (who: StaffMember | null) => void;
  onCancel: () => void;
}) {
  const useStaff = staff.length > 0;
  const pin = useStaff ? '0'.repeat(PIN_LENGTH) : boothPin;
  const [entry, setEntryState] = useState('');
  const [wrong, setWrong] = useState(0);
  const entryRef = useRef('');
  const setEntry = (v: string) => {
    entryRef.current = v;
    setEntryState(v);
  };

  const [wait, setWait] = useState(() => lockedFor(readLock()));
  useEffect(() => {
    if (!wait) return;
    const id = setInterval(() => setWait(lockedFor(readLock())), 1000);
    return () => clearInterval(id);
  }, [wait]);

  const press = (k: string) => {
    if (lockedFor(readLock())) return setWait(lockedFor(readLock()));
    const cur = entryRef.current;
    if (k === 'del') return setEntry(cur.slice(0, -1));
    if (cur.length >= pin.length) return;
    const next = cur + k;
    setEntry(next);
    if (next.length < pin.length) return;
    const fail = () => {
      const lock = afterMiss(readLock());
      writeLock(lock);
      setWait(lockedFor(lock));
      setWrong((w) => w + 1);
      setTimeout(() => setEntry(''), 400);
    };
    if (useStaff) {
      void matchStaff(staff, next, needBypass).then((who) => (who ? (writeLock(NO_LOCK), onSuccess(who)) : fail()));
    } else if (next === pin) (writeLock(NO_LOCK), onSuccess(null));
    else fail();
  };

  return (
    <div className="fixed inset-0 z-[100] bg-stage/95 text-stage-ink font-display flex flex-col items-center justify-center gap-8 select-none">
      <button type="button" onClick={onCancel} aria-label="Close" className="absolute top-6 right-6 w-12 h-12 rounded border border-stage-line flex items-center justify-center cursor-pointer hover:bg-stage-2">
        <X className="w-6 h-6" />
      </button>
      <h2 className="text-[28px] font-semibold">Staff PIN</h2>
      {wait > 0 && <p className="text-[16px] text-negative" role="alert">Locked. Try again in {wait}s.</p>}
      <div key={wrong} className={`flex gap-4 ${wrong ? 'animate-shake' : ''}`} aria-label="PIN">
        {Array.from({ length: pin.length }, (_, i) => (
          <span key={i} className={`w-4 h-4 rounded-full ${i < entry.length ? (wrong && entry.length === pin.length ? 'bg-negative' : 'bg-stage-ink') : 'border border-stage-muted'}`} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {KEYS.map((k, i) =>
          k === '' ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              type="button"
              onClick={() => press(k)}
              aria-label={k === 'del' ? 'Delete' : k}
              className="w-24 h-[64px] rounded bg-stage-2 hover:bg-stage-3 border border-stage-line text-[24px] font-medium flex items-center justify-center cursor-pointer"
            >
              {k === 'del' ? <Delete className="w-6 h-6" /> : k}
            </button>
          )
        )}
      </div>
    </div>
  );
}

interface StaffMenuProps {
  boothName?: string;
  syncing: boolean;
  offline: boolean;
  /** The app's update state as last reported (a download may already be underway). */
  update?: UpdateCheck | null;
  onSync: () => void;
  onSettings: () => void;
  onSessions: () => void;
  onClose: () => void;
}

export function StaffMenu({ boothName, syncing, offline, update: reported, onSync, onSettings, onSessions, onClose }: StaffMenuProps) {
  const bridge = electron();
  const [update, setUpdate] = useState<UpdateCheck | null>(reported && reported.status !== 'none' ? reported : null);
  const [checking, setChecking] = useState(false);

  useEffect(() => electron()?.onUpdate?.(setUpdate), []);

  const checkUpdate = async () => {
    if (!bridge) return;
    setChecking(true);
    try {
      setUpdate(await bridge.checkForUpdate());
    } catch {
      setUpdate({ status: 'error' });
    } finally {
      setChecking(false);
    }
  };

  const updateLabel = !update
    ? 'Check for update'
    : update.status === 'none'
      ? `Up to date${update.version ? ` (${update.version})` : ''}`
      : update.status === 'available' || update.status === 'downloading'
        ? `Downloading ${update.version ?? ''}${update.progress ? ` · ${Math.round(update.progress)}%` : ''}`
        : update.status === 'ready'
          ? `Install ${update.version ?? 'update'}`
          : 'Update check failed';

  const item = 'w-full h-[64px] px-5 rounded bg-stage-2 hover:bg-stage-3 border border-stage-line text-[20px] font-medium flex items-center gap-4 cursor-pointer text-left disabled:opacity-60';

  return (
    <div className="fixed inset-0 z-[100] bg-stage/95 text-stage-ink font-display flex items-center justify-center p-6 select-none">
      <div className="w-full max-w-md grid gap-3">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-[28px] font-semibold">{boothName || 'Staff'}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="w-12 h-12 rounded border border-stage-line flex items-center justify-center cursor-pointer hover:bg-stage-2">
            <X className="w-6 h-6" />
          </button>
        </div>
        <button type="button" className={item} onClick={onSettings}>
          <Settings className="w-6 h-6" /> Settings
        </button>
        <button type="button" className={item} onClick={onSessions}>
          <Images className="w-6 h-6" /> Sessions
        </button>
        <button type="button" className={item} onClick={onSync} disabled={syncing}>
          {syncing ? <Loader2 className="w-6 h-6 animate-spin" /> : <RefreshCw className="w-6 h-6" />}
          Sync
          {offline && <span className="ml-auto text-[15px] text-negative">Offline</span>}
        </button>
        {bridge && (
          <>
            <button
              type="button"
              className={item}
              disabled={checking || update?.status === 'downloading'}
              onClick={() => (update?.status === 'ready' && bridge.installUpdate ? void bridge.installUpdate() : void checkUpdate())}
            >
              {checking ? <Loader2 className="w-6 h-6 animate-spin" /> : <Download className="w-6 h-6" />} {updateLabel}
            </button>
            <button type="button" className={`${item} text-negative`} onClick={() => void bridge.quitApp()}>
              <LogOut className="w-6 h-6" /> Exit
            </button>
          </>
        )}
      </div>
    </div>
  );
}
