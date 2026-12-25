'use client';

import { createContext, useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { bestGrid } from '@/lib/booth/grid';
import { kioskColors } from '@/lib/booth/kioskColors';

/** The whole screen of the booth's computer, in the Owner's colours. */
export function Kiosk({ colors, children }: { colors: Parameters<typeof kioskColors>[0]; children: React.ReactNode }) {
  return (
    <main className="kiosk relative h-screen w-screen overflow-hidden bg-stage text-stage-ink font-display select-none touch-manipulation" style={kioskColors(colors) as React.CSSProperties}>
      {children}
    </main>
  );
}

/** What an Owner set for a screen in the dashboard: a title in place of the screen's own, and a picture behind it. */
export const OwnLook = createContext<{ title?: string; background?: string }>({});

export const behind = (picture?: string) => (picture ? { backgroundImage: `url(${JSON.stringify(picture)})` } : undefined);

const TONES = {
  main: 'bg-accent text-accent-ink [--edge:var(--color-accent-press)]',
  plain: 'bg-stage-3 text-stage-ink [--edge:color-mix(in_srgb,var(--color-stage-2),black_12%)]',
};

/** A button that sinks when pressed. */
export function PushButton({ tone = 'plain', className = '', ...button }: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof TONES }) {
  return (
    <button
      type="button"
      {...button}
      className={`push h-16 px-8 text-[1.5rem] font-semibold inline-flex items-center justify-center gap-3 whitespace-nowrap ${TONES[tone]} ${className}`}
    />
  );
}

const HOLD_MS = 3_000;

/** A quiet button in the corner that has to be held for three seconds, so a tap does nothing. */
export function HoldButton({ onHeld, children }: { onHeld: () => void; children: React.ReactNode }) {
  const [held, setHeld] = useState(false);
  const done = useEffectEvent(onHeld);
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => done(), HOLD_MS);
    return () => clearTimeout(timer);
  }, [held]);
  const stop = () => setHeld(false);
  return (
    <button
      type="button"
      onPointerDown={() => setHeld(true)}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      className="absolute left-8 bottom-8 overflow-hidden h-14 px-6 rounded-2xl border-[0.15rem] text-[1.25rem] font-semibold cursor-pointer touch-none select-none"
    >
      <span aria-hidden className={`absolute inset-0 origin-left bg-current opacity-30 ease-linear ${held ? 'scale-x-100 transition-[scale] duration-3000' : 'scale-x-0'}`} />
      {children}
    </button>
  );
}

export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: Array<[T, React.ReactNode]>; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="max-w-full p-1.5 rounded-2xl bg-stage-2 flex gap-1 overflow-x-auto [scrollbar-width:none]">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={v === value}
          onClick={() => onChange(v)}
          className={`h-12 px-[min(1.5rem,4vw)] rounded-xl text-[1.25rem] font-semibold whitespace-nowrap flex items-center gap-2 cursor-pointer ${v === value ? 'bg-stage-ink text-stage' : 'text-stage-muted'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

interface ScreenProps {
  title: string;
  /** Beside the title, or under it on a narrow screen. */
  tools?: React.ReactNode;
  back?: React.ReactNode;
  next?: React.ReactNode;
  /** In full colour. */
  pop?: boolean;
  children: React.ReactNode;
}

/** Every guest screen: title top left, the session clock top right, back bottom left, on bottom right. */
export function Screen({ title, tools, back, next, pop, children }: ScreenProps) {
  const own = useContext(OwnLook);
  return (
    <section style={behind(own.background)} className={`absolute inset-0 p-8 flex flex-col gap-6 bg-stage bg-cover bg-center text-stage-ink ${pop ? 'pop' : ''}`}>
      <header className="min-h-12 pr-32 flex flex-wrap items-center gap-x-8 gap-y-4">
        <h1 className="poster text-[3.25rem]">{own.title || title}</h1>
        {tools}
      </header>
      <div className="flex-1 min-h-0">{children}</div>
      {(back || next) && (
        <footer className="flex items-center justify-between gap-4">
          <div className="flex gap-4">{back}</div>
          <div className="flex gap-4">{next}</div>
        </footer>
      )}
    </section>
  );
}

/** Text as large as its box allows, up to `max` rem. */
export function Fit({ max, className = '', children }: { max: number; className?: string; children: string }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    const text = el?.firstElementChild as HTMLElement | null;
    if (!el || !text) return;
    const fit = () => {
      for (let size = max; size > 1; size *= 0.94) {
        text.style.fontSize = `${size}rem`;
        if (text.scrollHeight <= el.clientHeight && text.scrollWidth <= el.clientWidth) return;
      }
    };
    fit();
    void document.fonts.ready.then(fit);
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [max, children]);
  return (
    <div ref={box} className={`min-h-0 min-w-0 grid ${className}`}>
      <h1 className="poster min-w-0">{children}</h1>
    </div>
  );
}

const TILT = [-1.6, 1.1, -0.7, 1.7, -1.2, 0.8, 1.4];

/** A photo as a small paper print, never quite straight. */
export function Print({ src, index = 0, children }: { src: string; index?: number; children?: React.ReactNode }) {
  return (
    <span className="relative block w-full h-full p-[4%] bg-white shadow-[0_0.25rem_0.9rem_rgb(0_0_0/0.35)]" style={{ rotate: `${TILT[index % TILT.length]}deg` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="w-full h-full object-cover" />
      {children}
    </span>
  );
}

const GAP = 0.8;

/** Equal pictures, all in sight at once and as large as the space allows. */
export function PhotoGrid({ count, children }: { count: number; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ width: 0, height: 0, rem: 16 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setRoom({ width: el.clientWidth, height: el.clientHeight, rem: parseFloat(getComputedStyle(document.documentElement).fontSize) });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const gap = GAP * room.rem;
  const { columns, tile } = bestGrid(count, room.width, room.height, 4 / 3, gap);
  const width = Math.floor(tile);
  return (
    <div ref={box} className="w-full h-full grid place-content-center overflow-hidden">
      <div className="flex flex-wrap justify-center" style={{ gap, width: columns * width + (columns - 1) * gap + 1, ['--tile' as string]: `${width}px` }}>
        {width > 0 && children}
      </div>
    </div>
  );
}

/** One place in a PhotoGrid. */
export const TILE = 'relative w-(--tile) aspect-[4/3] cursor-pointer';

/** A number in a ring that runs out with it. */
export function Countdown({ left, from }: { left: number; from: number }) {
  return (
    <div role="timer" className="relative w-40 h-40 rounded-full bg-accent text-accent-ink grid place-items-center shadow-[0_0.5rem_2rem_rgb(0_0_0/0.35)]">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" fill="none" stroke="currentColor" strokeWidth={6}>
        <circle cx={50} cy={50} r={44} opacity={0.25} />
        <circle cx={50} cy={50} r={44} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - (left - 1) / Math.max(1, from)} strokeLinecap="round" className="transition-[stroke-dashoffset] duration-1000 ease-linear" />
      </svg>
      <span key={left} className="poster text-[6rem] tabular-nums animate-tick">
        {left}
      </span>
    </div>
  );
}

/** A word of praise, between two photos. */
export function Shout({ children }: { children: React.ReactNode }) {
  return <span className="poster text-[4rem] px-6 py-3 bg-accent text-accent-ink -rotate-3 animate-pop-in shadow-[0_0.5rem_2rem_rgb(0_0_0/0.35)]">{children}</span>;
}
