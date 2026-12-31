import { Check as Tick, X } from 'lucide-react';
import { PushButton } from '@/components/ui/kiosk';
import { electron } from '@/lib/booth/electron';
import type { AutoFix, Check } from '@/lib/booth/checks';
import { checkSays, checkSteps, checkTitle, doorLabel, doorOf, isAutoFix } from '@/lib/booth/troubleshootText';
import type { WelcomeLanguage } from '@/types/photobooth';

const MARK = {
  fail: { colour: 'bg-negative', sign: <X className="w-5 h-5" strokeWidth={3} />, en: 'Problem', id: 'Masalah' },
  warn: { colour: 'bg-[#b45309]', sign: '!', en: 'Warning', id: 'Peringatan' },
  ok: { colour: 'bg-positive', sign: <Tick className="w-5 h-5" strokeWidth={3} />, en: 'Works', id: 'Berfungsi' },
};

export function Mark({ status, lang }: { status: keyof typeof MARK; lang: WelcomeLanguage }) {
  const { colour, sign, [lang]: label } = MARK[status];
  return (
    <span role="img" aria-label={label} className={`w-8 h-8 shrink-0 rounded-full grid place-items-center text-white text-[1.3rem] font-bold leading-none ${colour}`}>
      {sign}
    </span>
  );
}

interface ProblemCardProps {
  check: Check;
  lang: WelcomeLanguage;
  /** What the booth has tried by itself. */
  tried: AutoFix[];
  /** There is a Settings screen to send somebody to. */
  settings?: boolean;
  children?: React.ReactNode;
}

/** What is wrong, what a person can do about it, and a button for that when there is one. */
export function ProblemCard({ check, lang, tried, settings = true, children }: ProblemCardProps) {
  // The booth tries what it can before it asks a person.
  const ask = !isAutoFix(check.fix) || tried.includes(check.fix);
  const door = ask ? doorOf(check) : undefined;
  const open = electron()?.openDoor;
  return (
    <section className="px-8 py-6 rounded-3xl bg-stage-2 grid grid-cols-[2rem_minmax(0,1fr)_auto] portrait:grid-cols-[2rem_minmax(0,1fr)] gap-x-6 gap-y-4 items-start">
      <Mark status={check.status === 'fail' ? 'fail' : 'warn'} lang={lang} />
      <div>
        <h2 className="text-[1.5rem] font-semibold">{checkTitle(check.id, lang)}</h2>
        <p className="text-[1.35rem]">{checkSays(check, lang)}</p>
        {ask && (
          <ol className="mt-3 pl-7 list-decimal grid gap-1.5 text-[1.35rem]">
            {checkSteps(check, lang, settings).map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        )}
      </div>
      <div className="grid gap-3 justify-items-start portrait:col-start-2">
        {children}
        {door && open && <PushButton onClick={() => void open(door)}>{doorLabel(door, lang)}</PushButton>}
      </div>
    </section>
  );
}
