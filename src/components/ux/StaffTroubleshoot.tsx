'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Check as Tick, Loader2, X } from 'lucide-react';
import { PushButton, Screen } from '@/components/ui/kiosk';
import { electron } from '@/lib/booth/electron';
import { fixAll, look, newPaper, restartBooth, type BoothNow } from '@/lib/booth/fixes';
import { autoFixes, isProblem, type Check, type Report, type StaffFix } from '@/lib/booth/troubleshoot';
import { checkSays, checkSteps, checkTitle, isAutoFix, isStaffFix, staffFixLabel } from '@/lib/booth/troubleshootText';

const COPY = {
  en: {
    title: 'Troubleshoot',
    back: 'Back',
    checking: 'Checking…',
    fixing: 'Fixing. This can take half a minute.',
    fine: 'Everything works.',
    problems: (n: number) => (n === 1 ? '1 problem' : `${n} problems`),
    fix: 'Fix',
    again: 'Check again',
    fixed: 'Fixed',
    status: { fail: 'Problem', warn: 'Warning', ok: 'Works' },
  },
  id: {
    title: 'Perbaikan',
    back: 'Kembali',
    checking: 'Memeriksa…',
    fixing: 'Memperbaiki. Bisa sampai setengah menit.',
    fine: 'Semuanya berfungsi.',
    problems: (n: number) => `${n} masalah`,
    fix: 'Perbaiki',
    again: 'Periksa lagi',
    fixed: 'Sudah beres',
    status: { fail: 'Masalah', warn: 'Peringatan', ok: 'Berfungsi' },
  },
};

const MARK = {
  fail: { colour: 'bg-negative', sign: <X className="w-5 h-5" strokeWidth={3} /> },
  warn: { colour: 'bg-[#b45309]', sign: '!' },
  ok: { colour: 'bg-positive', sign: <Tick className="w-5 h-5" strokeWidth={3} /> },
};

function Mark({ status, label }: { status: keyof typeof MARK; label: string }) {
  const { colour, sign } = MARK[status];
  return (
    <span role="img" aria-label={label} className={`w-8 h-8 shrink-0 rounded-full grid place-items-center text-white text-[1.3rem] font-bold leading-none ${colour}`}>
      {sign}
    </span>
  );
}

/** Checks the booth over, fixes what it can by itself, and says what staff can do about the rest. */
export function StaffTroubleshoot({ booth, onSessions, onBack }: { booth: BoothNow; onSessions: () => void; onBack: () => void }) {
  const lang = booth.config.language;
  const copy = COPY[lang];
  const [doing, setDoing] = useState<'check' | 'fix' | null>('check');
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
  const checkOver = async () => show({ checks: await look(latest.current), fixed: [], tried: [] });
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
            {doing === 'fix' ? copy.fixing : doing ? copy.checking : problems.length ? copy.problems(problems.length) : copy.fine}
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
              <section key={c.id} className="px-8 py-6 rounded-3xl bg-stage-2 grid grid-cols-[2rem_minmax(0,1fr)_auto] gap-x-6 gap-y-2 items-start">
                <Mark status={c.status === 'fail' ? 'fail' : 'warn'} label={copy.status[c.status === 'fail' ? 'fail' : 'warn']} />
                <div>
                  <h2 className="text-[1.5rem] font-semibold">{checkTitle(c.id, lang)}</h2>
                  <p className="text-[1.35rem]">{checkSays(c, lang)}</p>
                  {/* The booth tries what it can before it asks a person. */}
                  {(!isAutoFix(c.fix) || tried.includes(c.fix)) && (
                    <ol className="mt-3 pl-7 list-decimal grid gap-1.5 text-[1.35rem]">
                      {checkSteps(c, lang).map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  )}
                </div>
                {button(c)}
              </section>
            ))}

            <ul className="px-8 grid text-[1.35rem]">
              {checks
                .filter((c) => c.status === 'ok')
                .map((c) => (
                  <li key={c.id} className="min-h-14 py-1 flex items-center gap-6">
                    <Mark status="ok" label={copy.status.ok} />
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
