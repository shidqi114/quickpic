'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { HoldButton, PushButton, Screen, Tabs } from '@/components/ui/kiosk';
import { isProblem } from '@/lib/booth/checks';
import { electron } from '@/lib/booth/electron';
import { isThere, needed, onlyPrints } from '@/lib/booth/firstStart';
import { lookAtNew, newPaper, untilService, type BoothNow } from '@/lib/booth/fixes';
import { checkSays, checkTitle, isStaffFix, staffFixLabel } from '@/lib/booth/troubleshootText';
import type { PrinterState } from '@/lib/hardware/daemon-client';
import { setOperatorLang, useOperatorLang } from '@/lib/operatorLang';
import { Mark, ProblemCard } from './Problem';

const COPY = {
  en: {
    title: 'Getting ready',
    looking: 'Looking for the internet, camera and printer. The first time, this can take a minute.',
    ready: 'Ready for guests.',
    staff: 'To leave the start screen later, tap its top left corner and type your staff PIN. You set the PIN in the dashboard, under Users.',
    waits: 'This goes on by itself as soon as it works.',
    which: 'Is it one of these?',
    without: 'Start without printing',
    anyway: 'Start anyway',
    exit: 'Hold to exit',
  },
  id: {
    title: 'Menyiapkan photobox',
    looking: 'Mencari internet, kamera, dan printer. Yang pertama kali bisa sampai semenit.',
    ready: 'Siap untuk tamu.',
    staff: 'Untuk keluar dari layar awal nanti, ketuk pojok kiri atas lalu ketik PIN staf. PIN diatur di dasbor, menu Pengguna.',
    waits: 'Lanjut sendiri begitu semuanya berfungsi.',
    which: 'Apakah salah satu dari ini?',
    without: 'Mulai tanpa cetak',
    anyway: 'Tetap mulai',
    exit: 'Tahan untuk keluar',
  },
};

const AGAIN_MS = 5_000;
/** Long enough to read the last line. */
const READY_MS = 8_000;

interface SetupCheckProps {
  booth: BoothNow;
  /** Nobody has switched printing off for this photobox, so it should find a printer. */
  printing: boolean;
  /** A photo printer is there. */
  onPrinter: () => void;
  onPick: (printer: string) => void;
  /** `prints`: guests get theirs. */
  onDone: (prints: boolean) => void;
}

/**
 * Right after installing: looks for everything the photobox needs, fixes what it can, and says in plain steps what a
 * person can do about the rest. Goes on by itself once it works.
 */
export function SetupCheck({ booth, printing, onPrinter, onPick, onDone }: SetupCheckProps) {
  const lang = useOperatorLang();
  const copy = COPY[lang];
  const [found, setFound] = useState<Awaited<ReturnType<typeof lookAtNew>> | null>(null);
  /** Each round is one look at everything. */
  const [round, setRound] = useState(0);
  const again = () => setRound((n) => n + 1);
  const latest = useRef(booth);
  useEffect(() => {
    latest.current = booth;
  });

  const checks = needed(found?.checks ?? []);
  const problems = checks.filter(isProblem);
  // Nobody has to know that there is a service or a database, as long as they work.
  const fine = checks.filter((c) => !isProblem(c) && c.id !== 'service' && c.id !== 'cloud');
  const look = useEffectEvent(() => lookAtNew(() => latest.current, printing));
  const tell = useEffectEvent((printer: PrinterState) => void (isThere(printer) && onPrinter()));
  const done = useEffectEvent(() => onDone(true));

  useEffect(() => {
    let gone = false;
    let timer: ReturnType<typeof setTimeout>;
    void (async () => {
      if (round === 0) await untilService(latest.current);
      const now = await look();
      if (gone) return;
      setFound(now);
      const printer = needed(now.checks).find((c) => c.id === 'printer');
      if (printer) tell((printer.tag as PrinterState) ?? 'ready');
      const fine = !needed(now.checks).some(isProblem);
      timer = setTimeout(() => (fine ? done() : setRound(round + 1)), fine ? READY_MS : AGAIN_MS);
    })();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [round]);

  return (
    <div className="pop absolute inset-0">
      <Screen
        title={copy.title}
        tools={
          <Tabs
            value={lang}
            options={[
              ['en', 'EN'],
              ['id', 'ID'],
            ]}
            onChange={setOperatorLang}
          />
        }
        // The exit button sits in this corner.
        back={<span className="h-16" />}
        next={problems.length > 0 && <PushButton onClick={() => onDone(problems.every((c) => c.id !== 'printer'))}>{onlyPrints(checks) ? copy.without : copy.anyway}</PushButton>}
      >
        <div className="h-full overflow-y-auto">
          <div className="max-w-[64rem] min-h-full mx-auto grid gap-6 content-center">
            {!found && (
              <p role="status" className="flex items-center gap-6 text-[1.75rem] font-medium">
                <Loader2 className="w-10 h-10 shrink-0 animate-spin" /> {copy.looking}
              </p>
            )}
            {problems.map((c) => (
              <ProblemCard key={c.id} check={c} lang={lang} tried={found?.tried ?? []} settings={false}>
                {isStaffFix(c.fix) && <PushButton onClick={() => void newPaper(booth).then(again)}>{staffFixLabel(c.fix, lang)}</PushButton>}
              </ProblemCard>
            ))}
            {found && found.printers.length > 0 && (
              <div className="px-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                <h2 className="text-[1.5rem] font-semibold">{copy.which}</h2>
                {found.printers.map((p) => (
                  <PushButton
                    key={p.name}
                    onClick={() => {
                      onPick(p.name);
                      again();
                    }}
                  >
                    {p.label}
                  </PushButton>
                ))}
              </div>
            )}
            <div className={`px-8 ${problems.length ? 'flex flex-wrap gap-x-10 gap-y-3 text-[1.5rem]' : 'grid gap-6 text-[1.75rem]'}`}>
              {fine.map((c) => (
                <p key={c.id} className="flex items-center gap-x-5">
                  <Mark status="ok" lang={lang} />
                  <span className="font-semibold">{checkTitle(c.id, lang)}</span>
                  {!problems.length && <span className="ml-auto">{checkSays(c, lang)}</span>}
                </p>
              ))}
            </div>
            {found && (
              <div role="status" className="px-8 grid gap-2 text-[1.5rem]">
                <p className="font-semibold">{problems.length ? copy.waits : copy.ready}</p>
                {!problems.length && <p className="max-w-[46ch]">{copy.staff}</p>}
              </div>
            )}
          </div>
        </div>
      </Screen>
      <HoldButton onHeld={() => void electron()?.quitApp()}>{copy.exit}</HoldButton>
    </div>
  );
}
