'use client';

import { useEffect, useRef, useState } from 'react';
import { CameraViewfinder } from '@/components/CameraViewfinder';
import { SessionClock } from '@/components/ux/SessionClock';
import { Countdown, PushButton, Screen, Shout } from '@/components/ui/kiosk';
import { cameraPicture, canonOnScreen, canonPhoto, liveFrame } from '@/lib/booth/capture';
import { HELD } from '@/lib/booth/thenNow';
import { useLeftAlone } from '@/lib/booth/useLeftAlone';
import type { WelcomeLanguage } from '@/types/photobooth';

const COPY: Record<WelcomeLanguage, Record<'title' | 'question' | 'hold' | 'after' | 'take' | 'still' | 'skip' | 'check' | 'again' | 'use' | 'failed', string>> = {
  en: {
    title: 'Then & now',
    question: 'Do you have an old photo with you?',
    hold: 'Hold it up, on paper or on your phone, until it fills the bright part.',
    after: 'Then take the same pose again. Both photos go on your print.',
    take: 'Take the old photo',
    still: 'Hold still',
    skip: 'No, skip this',
    check: 'Is it sharp and straight?',
    again: 'Try again',
    use: 'Use it',
    failed: 'The camera gave no picture. Try again.',
  },
  id: {
    title: 'Dulu & kini',
    question: 'Bawa foto lama?',
    hold: 'Pegang di depan kamera, foto cetak atau di HP, sampai memenuhi bagian yang terang.',
    after: 'Lalu ulangi pose yang sama. Kedua foto ikut dicetak.',
    take: 'Ambil foto lama',
    still: 'Tahan',
    skip: 'Tidak, lewati',
    check: 'Sudah tajam dan lurus?',
    again: 'Coba lagi',
    use: 'Pakai ini',
    failed: 'Kamera tidak memberi gambar. Coba lagi.',
  },
};

/** A guest who walked on must not keep the booth, and one who paid must not lose the session: it goes on to the camera. */
const WAIT_SECONDS = 60;
const COUNT_FROM = 3;

interface OldPhotoStepProps {
  language: WelcomeLanguage;
  mirror: boolean;
  playAudio: boolean;
  onToggleAudio: () => void;
  cameraDeviceId?: string;
  useDslr: boolean;
  daemonUrl: string;
  /** With the old photo, or without one. */
  onDone: (oldPhoto: string | null) => void;
}

/** Before the first pose: the guest holds an old photo up to the camera. */
export function OldPhotoStep({ language, mirror, playAudio, onToggleAudio, cameraDeviceId, useDslr, daemonUrl, onDone }: OldPhotoStepProps) {
  const copy = COPY[language];
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  /** Seconds to the photo, 0 while it is taken. */
  const [count, setCount] = useState<number | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const here = useRef(true);
  const left = useLeftAlone(count === null, () => onDone(photo), WAIT_SECONDS);

  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  // A camera takes a moment to start, and a Canon can take the place of a webcam meanwhile.
  useEffect(() => {
    const id = setInterval(() => {
      const now = cameraPicture();
      setSize((was) => (was?.width === now?.width && was?.height === now?.height ? was : now && { width: now.width, height: now.height }));
    }, 300);
    return () => clearInterval(id);
  }, []);

  const take = async () => {
    setFailed(false);
    for (let n = COUNT_FROM; n > 0; n--) {
      setCount(n);
      await new Promise((r) => setTimeout(r, 1000));
      if (!here.current) return;
    }
    setCount(0);
    // Never mirrored: an old photo has to look as it did.
    const shot = { middle: HELD };
    const taken = (canonOnScreen() ? await canonPhoto(daemonUrl, shot) : null) ?? liveFrame(shot);
    if (!here.current) return;
    setPhoto(taken);
    setFailed(!taken);
    setCount(null);
  };

  const busy = count !== null;
  return (
    <>
      <Screen
        title={copy.title}
        back={
          photo ? (
            <PushButton onClick={() => setPhoto(null)}>{copy.again}</PushButton>
          ) : (
            <PushButton disabled={busy} onClick={() => onDone(null)}>
              {copy.skip}
            </PushButton>
          )
        }
        next={
          photo ? (
            <PushButton tone="main" onClick={() => onDone(photo)}>
              {copy.use}
            </PushButton>
          ) : (
            <PushButton tone="main" disabled={busy || !size} onClick={() => void take()}>
              {copy.take}
            </PushButton>
          )
        }
      >
        <div className="h-full grid gap-8 landscape:grid-rows-1 landscape:grid-cols-[minmax(0,1fr)_24rem] portrait:grid-rows-[minmax(0,1fr)_auto]">
          <div className="relative min-h-0 rounded-[2rem] overflow-hidden [--color-stage:#111] [--color-stage-ink:#fff] [--color-stage-muted:#a3a3a3]">
            <CameraViewfinder language={language} countdown={null} isCapturing={busy} filter="none" mirror={mirror} playAudio={playAudio} onToggleAudio={onToggleAudio} preferredDeviceId={cameraDeviceId} preferDslr={useDslr} daemonUrl={daemonUrl} />
            {size && !photo && <Outline {...size} />}
            {photo && (
              <div className="absolute inset-0 z-30 bg-stage grid">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo} alt="" className="w-full h-full min-h-0 object-contain" />
              </div>
            )}
            <div className="absolute z-[45] top-6 inset-x-0 grid justify-items-center pointer-events-none text-white">
              {count !== null && (count > 0 ? <Countdown left={count} from={COUNT_FROM} /> : <Shout>{copy.still}</Shout>)}
            </div>
          </div>
          <div className="self-center grid gap-5 text-[1.6rem] leading-[1.3]">
            {photo ? (
              <p className="text-[2rem] font-semibold">{copy.check}</p>
            ) : (
              <>
                <p className="text-[2rem] font-semibold">{copy.question}</p>
                <p>{copy.hold}</p>
                <p className="text-stage-muted">{copy.after}</p>
                {failed && <p role="alert">{copy.failed}</p>}
              </>
            )}
          </div>
        </div>
      </Screen>
      {left !== null && <SessionClock left={left} total={WAIT_SECONDS} />}
    </>
  );
}

/** Everything but the part that is taken, darker. Drawn in the picture's own measure, so it lies exactly on it. */
function Outline({ width, height }: { width: number; height: number }) {
  const [w, h] = [width * HELD, height * HELD];
  const [x, y] = [(width - w) / 2, (height - h) / 2];
  return (
    <svg aria-hidden viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 z-10 w-full h-full pointer-events-none">
      <path fillRule="evenodd" fill="#000" fillOpacity={0.6} d={`M0 0H${width}V${height}H0ZM${x} ${y}h${w}v${h}h${-w}Z`} />
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#fff" strokeWidth={width / 240} />
    </svg>
  );
}
