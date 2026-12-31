'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { PushButton, Screen } from '@/components/ui/kiosk';
import { electron } from '@/lib/booth/electron';
import { fixAll, look, newPaper, restartBooth, type BoothNow } from '@/lib/booth/fixes';
import { autoFixes, isProblem, type Check, type Report, type StaffFix } from '@/lib/booth/checks';
import { checkSays, checkTitle, isStaffFix, staffFixLabel } from '@/lib/booth/troubleshootText';
import { Mark, ProblemCard } from './Problem';

const COPY = {
  en: {
    title: 'Troubleshoot',
    back: 'Back',
    checking: 'Checking…',
    camera: 'Checking the camera…',
    fixing: 'Fixing. This can take half a minute.',
    fine: 'Everything works.',
    problems: (n: number) => (n === 1 ? '1 problem' : `${n} problems`),
    fix: 'Fix',
    again: 'Check again',
    fixed: 'Fixed',
  },
  id: {
    title: 'Perbaikan',
    back: 'Kembali',
    checking: 'Memeriksa…',
    camera: 'Memeriksa kamera…',
    fixing: 'Memperbaiki. Bisa sampai setengah menit.',
    fine: 'Semuanya berfungsi.',
    problems: (n: number) => `${n} masalah`,
    fix: 'Perbaiki',
    again: 'Periksa lagi',
    fixed: 'Sudah beres',
  },
};

/** Checks the booth over, fixes what it can by itself, and says what staff can do about the rest. */
export function StaffTroubleshoot({ booth, onSessions, onBack }: { booth: BoothNow; onSessions: () => void; onBack: () => void }) {
  const lang = booth.config.language;
  const copy = COPY[lang];
  /** 'camera': only the camera has not answered yet. */
  const [doing, setDoing] = useState<'check' | 'camera' | 'fix' | null>('check');
  const [result, setResult] = useState<Report | null>(null);
  /** Things change while a fix runs, so each step looks at the booth of that moment. */
  const latest = useRef(booth);
  useEffect(() => {
    latest.current = booth;
  });

  const show = (next: Report) => {
    setResult(next);
    setDoing(null);
  };
  const early = (checks: Check[]) => {
    setResult({ checks, fixed: [], tried: [] });
    setDoing('camera');
  };
  const checkOver = async () => show({ checks: await look(latest.current, early), fixed: [], tried: [] });
  const firstLook = useEffectEvent(checkOver);
  useEffect(() => void firstLook(), []);

  const again = () => {
    setDoing('check');
    void checkOver();
  };
  const fix = async () => {
    setDoing('fix');
    show(await fixAll(() => latest.current));
  };
  const byHand = async (what: StaffFix) => {
    if (what === 'openSessions') return onSessions();
    if (what === 'install') return void electron()?.installUpdate?.();
    setDoing('fix');
    if (what === 'reload') {
      // When it must not restart now, the list says why.
      if (await restartBooth()) return;
    } else await newPaper(latest.current);
    await checkOver();
  };

  const checks = result?.checks ?? [];
  const tried = result?.tried ?? [];
  const problems = checks.filter(isProblem);
  const canFix = autoFixes(checks).some((f) => !tried.includes(f));

  const button = (c: Check) =>
    isStaffFix(c.fix) && (
      <PushButton disabled={doing !== null} onClick={() => void byHand(c.fix as StaffFix)}>
        {staffFixLabel(c.fix, lang)}
      </PushButton>
    );

  return (
    <div className="absolute inset-0 z-[100]">
      <Screen
        title={copy.title}
        tools={
          <p role="status" className="text-[1.75rem] text-stage-muted">
            {doing ? { check: copy.checking, camera: copy.camera, fix: copy.fixing }[doing] : problems.length ? copy.problems(problems.length) : copy.fine}
          </p>
        }
        back={<PushButton onClick={onBack}>{copy.back}</PushButton>}
        next={
          <PushButton tone={canFix ? 'main' : 'plain'} disabled={doing !== null} onClick={() => (canFix ? void fix() : again())}>
            {doing && <Loader2 className="w-7 h-7 animate-spin" />}
            {canFix ? copy.fix : copy.again}
          </PushButton>
        }
      >
        <div className="h-full overflow-y-auto">
          <div className="max-w-[64rem] mx-auto grid gap-4">
            {problems.map((c) => (
              <ProblemCard key={c.id} check={c} lang={lang} tried={tried}>
                {button(c)}
              </ProblemCard>
            ))}

            <ul className="px-8 grid text-[1.35rem]">
              {checks
                .filter((c) => c.status === 'ok')
                .map((c) => (
                  <li key={c.id} className="min-h-14 py-1 flex items-center gap-6">
                    <Mark status="ok" lang={lang} />
                    <span className="font-semibold">{checkTitle(c.id, lang)}</span>
                    <span className="ml-auto text-right text-stage-muted">{result?.fixed.includes(c.id) ? copy.fixed : checkSays(c, lang)}</span>
                    {button(c)}
                  </li>
                ))}
            </ul>
          </div>
        </div>
      </Screen>
    </div>
  );
}
