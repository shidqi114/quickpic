'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, Images, Loader2, LogOut, RefreshCw, Settings, Wrench } from 'lucide-react';
import { electron, type UpdateCheck } from '@/lib/booth/electron';
import { NO_LOCK, afterMiss, lockedFor, readLock, writeLock } from '@/lib/booth/pinLock';
import { checkPin, PIN_LENGTH, type StaffMember } from '@/lib/booth/staff';
import { useDigitKeys } from '@/lib/booth/useDigitKeys';
import { PushButton } from '@/components/ui/kiosk';
import type { WelcomeLanguage } from '@/types/photobooth';
import { KeyPad, PadScreen } from './KeyPad';

/** Longest wait for the Users list after a miss. */
const RELOAD_MS = 5000;

const COPY = {
  en: {
    title: 'Staff PIN',
    locked: (s: number) => `Locked. Try again in ${s}s.`,
    wrong: 'Wrong PIN.',
    noBypass: "This PIN can't skip payment.",
    noUsers: 'No PIN yet. Set one in the dashboard, under Users.',
    offline: "Can't load PINs. Check the internet.",
  },
  id: {
    title: 'PIN staf',
    locked: (s: number) => `Terkunci. Coba lagi dalam ${s} detik.`,
    wrong: 'PIN salah.',
    noBypass: 'PIN ini tidak bisa melewati pembayaran.',
    noUsers: 'Belum ada PIN. Atur di dashboard, menu Pengguna.',
    offline: 'PIN gagal dimuat. Periksa internet.',
  },
};

/** Invisible top-left target that opens the staff PIN. */
export function StaffCorner({ onOpen }: { onOpen: () => void }) {
  return <button type="button" aria-label="Staff" onClick={onOpen} className="block w-20 h-20 cursor-default" />;
}

/**
 * PIN keypad. With staff set up it takes any member's 6-digit PIN (`needBypass`: only those who may skip
 * payment). With none, the booth's own PIN still works. A wrong PIN shakes and clears.
 * After a miss the Users are read once more, so a PIN set a moment ago works.
 */
export function StaffPinPad({
  language = 'en',
  pin: boothPin,
  staff = [],
  reloadStaff,
  needBypass = false,
  onSuccess,
  onCancel,
}: {
  language?: WelcomeLanguage;
  pin: string;
  staff?: StaffMember[];
  reloadStaff: () => Promise<StaffMember[] | null>;
  needBypass?: boolean;
  onSuccess: (who: StaffMember | null) => void;
  onCancel: () => void;
}) {
  const copy = COPY[language];
  const length = staff.length > 0 ? PIN_LENGTH : boothPin.length || PIN_LENGTH;
  const [entry, setEntryState] = useState('');
  const [wrong, setWrong] = useState(0);
  const [note, setNote] = useState('');
  const entryRef = useRef('');
  const busy = useRef(false);
  const open = useRef(true);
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

  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const press = (k: string) => {
    if (busy.current) return;
    if (lockedFor(readLock())) return setWait(lockedFor(readLock()));
    const cur = entryRef.current;
    if (k === 'del') return setEntry(cur.slice(0, -1));
    if (cur.length >= length) return;
    const next = cur + k;
    setEntry(next);
    setNote('');
    if (next.length < length) return;
    busy.current = true;
    const reload = () => Promise.race([reloadStaff(), new Promise<null>((r) => setTimeout(() => r(null), RELOAD_MS))]);
    void checkPin({ entry: next, staff, boothPin, needBypass, reload }).then((res) => {
      if (!open.current) return;
      if (res.ok) {
        busy.current = false;
        writeLock(NO_LOCK);
        return onSuccess(res.who);
      }
      // With no PIN to compare against, it was not a wrong guess.
      if (res.reason === 'wrong' || res.reason === 'noBypass') {
        const lock = afterMiss(readLock());
        writeLock(lock);
        setWait(lockedFor(lock));
      }
      setNote(copy[res.reason]);
      setWrong((w) => w + 1);
      setTimeout(() => {
        setEntry('');
        busy.current = false;
      }, 400);
    });
  };
  useDigitKeys(press);

  return (
    <PadScreen title={copy.title} onClose={onCancel}>
      <p role="alert" className="min-h-8 -my-2 text-[1.4rem] text-center">
        {wait > 0 ? copy.locked(wait) : note}
      </p>
      <div key={wrong} className={`flex gap-5 ${wrong ? 'animate-shake' : ''}`} aria-label="PIN">
        {Array.from({ length }, (_, i) => (
          <span key={i} className={`w-7 h-7 rounded-full ${i < entry.length ? (wrong && entry.length === length ? 'bg-negative' : 'bg-stage-ink') : 'border-[0.2rem] border-stage-muted'}`} />
        ))}
      </div>
      <KeyPad onPress={press} />
    </PadScreen>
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
  onTroubleshoot: () => void;
  onClose: () => void;
}

export function StaffMenu({ boothName, syncing, offline, update: reported, onSync, onSettings, onSessions, onTroubleshoot, onClose }: StaffMenuProps) {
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

  const item = 'w-full !justify-start';

  return (
    <PadScreen title={boothName || 'Staff'} onClose={onClose}>
      <div className="w-full max-w-[28rem] grid gap-3">
        <PushButton className={item} onClick={onSettings}>
          <Settings className="w-7 h-7" /> Settings
        </PushButton>
        <PushButton className={item} onClick={onSessions}>
          <Images className="w-7 h-7" /> Sessions
        </PushButton>
        <PushButton className={item} onClick={onTroubleshoot}>
          <Wrench className="w-7 h-7" /> Troubleshoot
        </PushButton>
        <PushButton className={item} onClick={onSync} disabled={syncing}>
          {syncing ? <Loader2 className="w-7 h-7 animate-spin" /> : <RefreshCw className="w-7 h-7" />}
          Sync
          {offline && <span className="ml-auto text-[1.25rem] px-3 py-1 rounded-lg bg-negative text-white">Offline</span>}
        </PushButton>
        {bridge && (
          <>
            <PushButton
              className={item}
              disabled={checking || update?.status === 'downloading'}
              onClick={() => (update?.status === 'ready' && bridge.installUpdate ? void bridge.installUpdate() : void checkUpdate())}
            >
              {checking ? <Loader2 className="w-7 h-7 animate-spin" /> : <Download className="w-7 h-7" />} {updateLabel}
            </PushButton>
            <PushButton className={item} onClick={() => void bridge.quitApp()}>
              <LogOut className="w-7 h-7" /> Exit
            </PushButton>
          </>
        )}
      </div>
    </PadScreen>
  );
}
