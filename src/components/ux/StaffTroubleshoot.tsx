'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Loader2, RefreshCw, X } from 'lucide-react';
import { PushButton, Screen } from '@/components/ui/kiosk';
import type { BoothConfig } from '@/lib/booth/settings';
import type { BoothDoc, LocalPairing } from '@/lib/booth/repo';
import { diagnose, summarize, type Check as CheckRow, type CheckId, type CheckStatus, type FixId } from '@/lib/booth/troubleshoot';
import { fixCommon, runFix, scan, type FixActions, type FixContext, type LiveState } from '@/lib/booth/fixes';
import type { WelcomeLanguage } from '@/types/photobooth';

interface Props {
  pairing: LocalPairing;
  config: BoothConfig;
  booth: BoothDoc | null;
  live: LiveState;
  actions: FixActions;
  onBack: () => void;
}

type Lang = WelcomeLanguage;
type Pair = { en: string; id: string };

const UI: Record<string, Pair> = {
  title: { en: 'Troubleshoot', id: 'Perbaikan' },
  back: { en: 'Back', id: 'Kembali' },
  scanning: { en: 'Checking the booth…', id: 'Memeriksa photobox…' },
  allClear: { en: 'Everything looks good.', id: 'Semuanya baik.' },
  someWarn: { en: 'Some things need a look.', id: 'Ada yang perlu dicek.' },
  someFail: { en: 'Something needs fixing.', id: 'Ada yang perlu diperbaiki.' },
  fixAll: { en: 'Fix common problems', id: 'Perbaiki masalah umum' },
  fixing: { en: 'Fixing…', id: 'Memperbaiki…' },
  recheck: { en: 'Check again', id: 'Periksa lagi' },
  fix: { en: 'Fix', id: 'Perbaiki' },
  fixed: { en: 'Done — checking again', id: 'Selesai — memeriksa lagi' },
  needsApp: { en: 'Open this on the booth’s own app.', id: 'Buka ini di aplikasi photobox.' },
  passed: { en: '{n} checks passed', id: '{n} pemeriksaan lolos' },
  done: { en: 'Fixed what it could. Here’s where things stand.', id: 'Memperbaiki yang bisa. Berikut keadaannya.' },
};

/** What each check is about. */
const TITLE: Record<CheckId, Pair> = {
  internet: { en: 'Internet', id: 'Internet' },
  cloud: { en: 'QuickPic cloud', id: 'Cloud QuickPic' },
  service: { en: 'Hardware service', id: 'Layanan perangkat' },
  pairing: { en: 'Pairing', id: 'Pemasangan' },
  camera: { en: 'Camera', id: 'Kamera' },
  printer: { en: 'Printer', id: 'Printer' },
  paper: { en: 'Paper left', id: 'Sisa kertas' },
  clock: { en: 'Clock', id: 'Jam' },
  settings: { en: 'Settings sync', id: 'Sinkron pengaturan' },
  uploads: { en: 'Photo uploads', id: 'Unggahan foto' },
  outbox: { en: 'Offline sales', id: 'Penjualan offline' },
  failedPrints: { en: 'Prints owed', id: 'Cetakan tertunda' },
  storage: { en: 'Storage', id: 'Penyimpanan' },
  pin: { en: 'Staff PIN', id: 'PIN staf' },
  update: { en: 'App update', id: 'Pembaruan aplikasi' },
};

/** The plain-language detail for a check, by its status and sub-reason. */
function detail(c: CheckRow, lang: Lang): string {
  const n = c.n ?? 0;
  const pick = (en: string, id: string) => (lang === 'id' ? id : en).replace('{n}', String(n));
  if (c.status === 'ok') {
    if (c.id === 'uploads' && n > 0) return pick(`${n} uploading in the background`, `${n} sedang diunggah di latar`);
    if (c.id === 'outbox' && n > 0) return pick(`${n} waiting to send`, `${n} menunggu dikirim`);
    return pick('Working', 'Berfungsi');
  }
  switch (c.id) {
    case 'internet':
      return pick('No internet connection.', 'Tidak ada koneksi internet.');
    case 'cloud':
      return pick('Can’t reach the cloud right now.', 'Tidak bisa menjangkau cloud saat ini.');
    case 'service':
      return pick('The camera and printer service isn’t answering.', 'Layanan kamera dan printer tidak merespons.');
    case 'pairing':
      return pick('This computer isn’t paired with a photobox.', 'Komputer ini belum dipasangkan dengan photobox.');
    case 'camera':
      return c.tag === 'dslr' ? pick('The DSLR isn’t responding.', 'DSLR tidak merespons.') : pick('No camera was found.', 'Kamera tidak ditemukan.');
    case 'printer':
      if (c.tag === 'paper') return pick('The printer is out of paper.', 'Kertas printer habis.');
      if (c.tag === 'stopped') return pick('The printer is stopped, with jobs stuck.', 'Printer berhenti, antrean tersangkut.');
      if (c.tag === 'offline') return pick('The printer is offline.', 'Printer offline.');
      return pick('No printer was found.', 'Printer tidak ditemukan.');
    case 'paper':
      return c.status === 'fail' ? pick('The roll is likely empty.', 'Roll kemungkinan habis.') : pick('About {n} prints left on the roll.', 'Sekitar {n} cetakan tersisa di roll.');
    case 'clock':
      return pick('This computer’s clock is off by about {n} s.', 'Jam komputer meleset sekitar {n} detik.');
    case 'settings':
      return pick('{n} setting change hasn’t synced.', '{n} perubahan pengaturan belum tersinkron.');
    case 'uploads':
      return pick('{n} photos are stuck uploading.', '{n} foto tersangkut saat diunggah.');
    case 'outbox':
      return pick('{n} sales were made offline and haven’t sent.', '{n} penjualan dibuat offline dan belum terkirim.');
    case 'failedPrints':
      return pick('{n} sessions have prints the booth still owes.', '{n} sesi punya cetakan yang masih tertunda.');
    case 'storage':
      return c.tag === 'notPersisted' ? pick('The browser may clear this booth’s storage.', 'Browser mungkin menghapus penyimpanan photobox.') : pick('Storage is {n}% full.', 'Penyimpanan {n}% penuh.');
    case 'pin':
      return pick('No PIN set, so staff can’t open this menu next time. Set one in the dashboard.', 'Belum ada PIN, jadi staf tidak bisa membuka menu ini lain kali. Atur di dashboard.');
    case 'update':
      return pick('An update is ready to install.', 'Pembaruan siap dipasang.');
    default:
      return '';
  }
}

const FIX_LABEL: Partial<Record<FixId, Pair>> = {
  recheck: { en: 'Check again', id: 'Periksa lagi' },
  syncClock: { en: 'Fix the clock', id: 'Perbaiki jam' },
  resync: { en: 'Sync now', id: 'Sinkron sekarang' },
  retryUploads: { en: 'Retry uploads', id: 'Unggah lagi' },
  flushOutbox: { en: 'Send now', id: 'Kirim sekarang' },
  restartCamera: { en: 'Restart camera', id: 'Mulai ulang kamera' },
  restartService: { en: 'Restart service', id: 'Mulai ulang layanan' },
  clearPrintJobs: { en: 'Clear the queue', id: 'Bersihkan antrean' },
  retryPrints: { en: 'Go to Sessions', id: 'Ke Sesi' },
  freeSpace: { en: 'Free up space', id: 'Kosongkan ruang' },
  persistStorage: { en: 'Protect storage', id: 'Lindungi penyimpanan' },
  installUpdate: { en: 'Install update', id: 'Pasang pembaruan' },
  openPairing: { en: 'Pair now', id: 'Pasangkan' },
  paperReloaded: { en: 'Paper changed', id: 'Kertas diganti' },
};

const DOT: Record<CheckStatus, string> = {
  ok: 'var(--color-positive)',
  warn: '#d97706',
  fail: 'var(--color-negative)',
  skip: 'transparent',
};

export function StaffTroubleshoot({ pairing, config, booth, live, actions, onBack }: Props) {
  const lang: Lang = config.language;
  const t = (p: Pair | undefined, n?: number) => (p ? (lang === 'id' ? p.id : p.en).replace('{n}', String(n ?? '')) : '');
  const [checks, setChecks] = useState<CheckRow[] | null>(null);
  // Starts scanning on first paint, so the effect does no synchronous setState.
  const [busy, setBusy] = useState<null | 'scan' | 'common' | FixId>('scan');
  const [note, setNote] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const ctx: FixContext = { pairing, config, booth, actions };

  // Reads state only after the scan resolves, never synchronously inside the effect.
  const run = useCallback(async () => {
    const snap = await scan(ctx, live).catch(() => null);
    if (!alive.current) return;
    setChecks(snap ? diagnose(snap) : []);
    setBusy(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairing.boothId, config, booth, live.uploadsStuck, live.updateReady, live.hasStaff]);

  useEffect(() => {
    void run();
  }, [run]);

  /** Staff asked for another pass. */
  const rescan = () => {
    if (busy) return;
    setBusy('scan');
    setNote(null);
    void run();
  };

  const applyOne = async (c: CheckRow) => {
    if (!c.fix || busy) return;
    setBusy(c.fix);
    const outcome = await runFix(c.fix, ctx).catch(() => ({ ok: false as const }));
    if (!alive.current) return;
    // Fixes that navigate away (pairing, sessions, update) have already left this screen.
    if ('reason' in outcome && outcome.reason === 'manual') return;
    if ('reason' in outcome && outcome.reason === 'needsApp') setNote(t(UI.needsApp));
    await run();
  };

  const fixAll = async () => {
    if (!checks || busy) return;
    const { fixable } = summarize(checks);
    if (!fixable.length) return void run();
    setBusy('common');
    await fixCommon(fixable, ctx).catch(() => {});
    if (!alive.current) return;
    setNote(t(UI.done));
    await run();
  };

  const sum = checks ? summarize(checks) : null;
  const shown = (checks ?? []).filter((c) => c.status !== 'skip');
  const passed = (checks ?? []).filter((c) => c.status === 'ok').length;
  const headline = !sum ? UI.scanning : sum.worst === 'fail' ? UI.someFail : sum.worst === 'warn' ? UI.someWarn : UI.allClear;

  return (
    <div className="absolute inset-0 z-[100]">
      <Screen
        title={t(UI.title)}
        tools={
          <PushButton onClick={rescan} disabled={!!busy}>
            {busy === 'scan' ? <Loader2 className="w-6 h-6 animate-spin" /> : <RefreshCw className="w-6 h-6" />}
            {t(UI.recheck)}
          </PushButton>
        }
        back={<PushButton onClick={onBack}>{t(UI.back)}</PushButton>}
      >
        <div className="h-full overflow-y-auto">
          <div className="w-full max-w-[46rem] mx-auto grid gap-3">
            <div className="rounded-3xl bg-stage-2 px-6 py-5 flex items-center justify-between gap-5">
              <div className="min-w-0">
                <p className="text-[1.7rem] font-semibold">{t(headline)}</p>
                {sum && <p className="text-[1.3rem] text-stage-muted">{t(UI.passed, passed)}</p>}
              </div>
              <PushButton tone="main" onClick={() => void fixAll()} disabled={!sum || !!busy || sum.healthy}>
                {busy === 'common' ? <Loader2 className="w-7 h-7 animate-spin" /> : null}
                {busy === 'common' ? t(UI.fixing) : t(UI.fixAll)}
              </PushButton>
            </div>

            {note && (
              <p role="status" className="text-[1.3rem] text-center text-stage-muted">
                {note}
              </p>
            )}

            {busy === 'scan' && !checks ? (
              <div className="grid place-items-center py-16">
                <Loader2 className="w-12 h-12 animate-spin text-stage-muted" />
              </div>
            ) : (
              shown.map((c) => {
                const fixing = busy === c.fix;
                return (
                  <div key={c.id} className="min-h-[5rem] px-6 py-4 rounded-3xl bg-stage-2 flex items-center justify-between gap-5">
                    <div className="flex items-start gap-4 min-w-0">
                      <span className="mt-2 w-4 h-4 rounded-full shrink-0 grid place-items-center" style={{ backgroundColor: DOT[c.status] }}>
                        {c.status === 'ok' && <Check className="w-3 h-3 text-white" />}
                        {c.status === 'fail' && <X className="w-3 h-3 text-white" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[1.45rem] font-medium">{t(TITLE[c.id])}</p>
                        <p className="text-[1.25rem] text-stage-muted">{detail(c, lang)}</p>
                      </div>
                    </div>
                    {c.fix && c.status !== 'ok' && (
                      <button
                        type="button"
                        onClick={() => void applyOne(c)}
                        disabled={!!busy}
                        className="shrink-0 h-14 min-w-32 px-5 rounded-2xl bg-stage-3 text-stage-ink text-[1.3rem] font-medium grid place-items-center cursor-pointer disabled:opacity-40"
                      >
                        {fixing ? <Loader2 className="w-6 h-6 animate-spin" /> : t(FIX_LABEL[c.fix])}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </Screen>
    </div>
  );
}
