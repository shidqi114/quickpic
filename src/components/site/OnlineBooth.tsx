'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Download, ImagePlus, RotateCcw, Share2, SwitchCamera, Volume2, VolumeX } from 'lucide-react';
import { FilterChoices, StickerChoices } from '@/components/ui/DecorateTools';
import { FramePreview } from '@/components/ui/FramePreview';
import { Countdown, Shout, Tabs } from '@/components/ui/kiosk';
import { StickerCanvasLayer } from '@/components/ui/StickerCanvasLayer';
import { photoboothAudio } from '@/lib/audio';
import { BUILT_IN_FILTERS, filterCss } from '@/lib/booth/filters';
import { frameAspect } from '@/lib/booth/printSize';
import { newSticker } from '@/lib/booth/stickers';
import { renderStrip } from '@/lib/compositor';
import { saveBlob } from '@/lib/download';
import { SHOTS, stripFrames } from '@/lib/site/onlineStrip';
import type { Lang } from '@/lib/site/pages';
import type { SlotAdjustment, StickerItem } from '@/types/photobooth';
import { buttonLook, lead, StartDisc, title, wide } from './parts';
import { StartPicture } from './StartPicture';

const COPY = {
  en: {
    name: 'Free online photobooth',
    lead: 'Take four photos, decorate them, and save the strip. Your photos stay on your device.',
    start: 'Start',
    own: 'Use my own photos',
    allow: 'Allow the camera',
    pose: (n: number, total: number) => `Pose ${n} of ${total}`,
    words: ['Nice!', 'Love it!', 'Wow!', 'Perfect!'],
    sound: 'Sound',
    turn: 'Switch camera',
    back: 'Back',
    noCamera: 'No camera yet',
    noCameraHint: 'Allow the camera for this site in your browser, then try again. Or go on without one.',
    notRead: 'This browser can’t open those files. Try JPEG or PNG photos.',
    again: 'Try again',
    drawings: 'Use our drawings',
    decorate: 'Decorate your strip',
    frame: 'Frame',
    filters: 'Filters',
    stickers: 'Stickers',
    text: 'Text on the strip',
    photo: (n: number) => `Photo ${n}`,
    remove: 'Remove',
    retake: 'Retake this photo',
    over: 'Start over',
    share: 'Share',
    save: 'Save strip',
    saved: 'Saved with your downloads.',
    failed: 'That didn’t work. Try again.',
  },
  id: {
    name: 'Photobooth online gratis',
    lead: 'Ambil empat foto, hias, lalu simpan stripnya. Foto Anda tetap di perangkat ini.',
    start: 'Mulai',
    own: 'Pakai foto sendiri',
    allow: 'Izinkan kamera',
    pose: (n: number, total: number) => `Pose ${n} dari ${total}`,
    words: ['Keren!', 'Mantap!', 'Wow!', 'Cakep!'],
    sound: 'Suara',
    turn: 'Ganti kamera',
    back: 'Kembali',
    noCamera: 'Kamera belum ada',
    noCameraHint: 'Izinkan kamera untuk situs ini di browser Anda, lalu coba lagi. Atau lanjut tanpa kamera.',
    notRead: 'Browser ini tidak bisa membuka file itu. Coba foto JPEG atau PNG.',
    again: 'Coba lagi',
    drawings: 'Pakai gambar kami',
    decorate: 'Hias strip Anda',
    frame: 'Frame',
    filters: 'Filter',
    stickers: 'Stiker',
    text: 'Teks di strip',
    photo: (n: number) => `Foto ${n}`,
    remove: 'Hapus',
    retake: 'Ulangi foto ini',
    over: 'Mulai dari awal',
    share: 'Bagikan',
    save: 'Simpan strip',
    saved: 'Tersimpan di unduhan Anda.',
    failed: 'Tidak berhasil. Coba lagi.',
  },
};
type Copy = (typeof COPY)[Lang];

const COUNT_FROM = 3;
const DRAWINGS = ['friends-1', 'friends-5', 'friends-2', 'friends-8'].map((name) => `/site/photos/${name}.svg`);
const FILE_NAME = 'photobooth-strip.jpg';

const nap = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** What a camera or a file shows, cut to 4:3. */
function still(source: HTMLVideoElement | HTMLImageElement, mirror = false): string {
  const [w, h] = source instanceof HTMLVideoElement ? [source.videoWidth, source.videoHeight] : [source.naturalWidth, source.naturalHeight];
  const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 900 });
  const ctx = canvas.getContext('2d')!;
  const scale = Math.max(canvas.width / w, canvas.height / h);
  ctx.setTransform(mirror ? -scale : scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
  ctx.drawImage(source, -w / 2, -h / 2);
  return canvas.toDataURL('image/jpeg', 0.92);
}

/** The pictures among the chosen files, repeated until the strip is full. */
async function openFiles(files: File[]): Promise<string[]> {
  const photos: string[] = [];
  for (const file of files.slice(0, SHOTS)) {
    const img = new Image();
    img.src = URL.createObjectURL(file);
    // One that can't be opened is left out.
    await img.decode().then(() => photos.push(still(img)), () => {});
    URL.revokeObjectURL(img.src);
  }
  return photos.length ? Array.from({ length: SHOTS }, (_, i) => photos[i % photos.length]) : [];
}

type Stage = 'start' | 'camera' | 'decorate';

const NO_PHOTOS: null[] = Array(SHOTS).fill(null);
const ALL = NO_PHOTOS.map((_, i) => i);

/** A small photobooth in the browser. Nothing leaves the device. */
export function OnlineBooth({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  const [stage, setStage] = useState<Stage>('start');
  const [photos, setPhotos] = useState<(string | null)[]>(NO_PHOTOS);
  /** The places the camera takes a photo for: all of them, or the one that is retaken. */
  const [places, setPlaces] = useState(ALL);
  const [trouble, setTrouble] = useState<string | null>(null);
  /** What was chosen for the strip. It stays while a photo is retaken. */
  const [strip, setStrip] = useState<StripChoices>(NEW_STRIP);
  const section = useRef<HTMLElement>(null);

  // A new screen starts at its top, also for a keyboard or a screen reader.
  const shown = useRef(stage);
  useLayoutEffect(() => {
    if (shown.current === stage) return;
    shown.current = stage;
    section.current?.scrollIntoView();
    section.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }, [stage]);

  const shoot = (which: number[]) => {
    // Safari only lets a page make sounds after one that follows a tap.
    photoboothAudio.playCountdownBeep();
    setTrouble(null);
    setPlaces(which);
    setStage('camera');
  };
  const start = () => {
    setPhotos(NO_PHOTOS);
    shoot(ALL);
  };
  const use = (list: string[]) => {
    setTrouble(list.length ? null : copy.notRead);
    if (!list.length) return;
    setPhotos(list);
    setStage('decorate');
  };
  /** Where the camera was opened. A photo that was to be retaken is still there. */
  const back = () => setStage(places === ALL ? 'start' : 'decorate');

  return (
    <section ref={section} className={`text-white overflow-clip ${stage === 'start' ? 'bg-accent' : 'min-h-svh bg-stage'}`}>
      {stage === 'start' && (
        <div className={`${wide} grid items-center gap-x-24 gap-y-16 pt-8 pb-24 lg:min-h-[min(48rem,calc(100svh-4.75rem))] lg:grid-cols-[minmax(0,12fr)_minmax(0,13fr)] lg:pt-2 lg:pb-20`}>
          <div className="grid gap-8 justify-items-start">
            <h1 tabIndex={-1} className={`${title.h1} outline-none`}>
              {copy.name}
            </h1>
            <p className={`${lead} max-w-[34rem]`}>{copy.lead}</p>
            {trouble && (
              <div role="alert" className="grid gap-1.5 p-5 rounded-2xl bg-ink max-w-[34rem]">
                {trouble !== copy.notRead && <p className={title.h3}>{copy.noCamera}</p>}
                <p className="text-[1.1rem] leading-[1.45]">{trouble}</p>
              </div>
            )}
            <div className={`flex flex-wrap items-center ${trouble ? 'gap-5' : 'gap-x-12 gap-y-10'}`}>
              {trouble ? (
                <button type="button" onClick={start} className={buttonLook('white')}>
                  {copy.again}
                </button>
              ) : (
                <button type="button" onClick={start} className="group rounded-full cursor-pointer">
                  <StartDisc>{copy.start}</StartDisc>
                </button>
              )}
              <label className={`${buttonLook('blue')} has-focus-visible:outline-3 has-focus-visible:outline-offset-4`}>
                <ImagePlus className="w-6 h-6" aria-hidden /> {copy.own}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    const files = [...(e.target.files ?? [])];
                    e.target.value = '';
                    if (files.length) void openFiles(files).then(use);
                  }}
                />
              </label>
              {trouble && (
                <button type="button" onClick={() => use(DRAWINGS)} className={buttonLook('blue')}>
                  {copy.drawings}
                </button>
              )}
            </div>
          </div>
          <div className="w-[80%] max-w-[34rem] lg:order-first lg:w-[84%] lg:max-w-none">
            <StartPicture poses={['couple-1', 'couple-2', 'couple-3', 'couple-4']} />
          </div>
        </div>
      )}

      {stage === 'camera' && (
        <Camera
          copy={copy}
          photos={photos}
          places={places}
          onPhoto={(i, photo) => setPhotos((all) => all.map((p, n) => (n === i ? photo : p)))}
          onDone={() => setStage('decorate')}
          onBack={back}
          onNoCamera={() => {
            setTrouble(copy.noCameraHint);
            back();
          }}
        />
      )}

      {stage === 'decorate' && (
        <Decorate
          lang={lang}
          photos={photos}
          strip={strip}
          trouble={trouble}
          onChange={(change) => setStrip((s) => ({ ...s, ...change }))}
          onRetake={(i) => shoot([i])}
          onOver={() => {
            setPhotos(NO_PHOTOS);
            setStrip(NEW_STRIP);
            setStage('start');
          }}
        />
      )}
    </section>
  );
}

interface CameraProps {
  copy: Copy;
  /** One place for each photo. */
  photos: (string | null)[];
  /** The places to take a photo for. */
  places: number[];
  onPhoto: (index: number, photo: string) => void;
  onDone: () => void;
  onBack: () => void;
  onNoCamera: () => void;
}

/** Takes the photos by itself, with a countdown before each. */
function Camera({ copy, photos, places, onPhoto, onDone, onBack, onNoCamera }: CameraProps) {
  const video = useRef<HTMLVideoElement>(null);
  /** The place the next photo is for. Another camera goes on from there. */
  const [next, setNext] = useState(places[0]);
  const [cameras, setCameras] = useState<string[]>([]);
  const [cameraId, setCameraId] = useState<string>();
  const [live, setLive] = useState(false);
  const [mirror, setMirror] = useState(true);
  const [count, setCount] = useState<number | null>(null);
  const [flash, setFlash] = useState(0);
  const [sound, setSound] = useState(true);

  // What the running countdown needs to know, without starting it again.
  const now = useRef({ next, places, sound, mirror, onPhoto, onDone, onNoCamera });
  useEffect(() => {
    now.current = { next, places, sound, mirror, onPhoto, onDone, onNoCamera };
  });

  useEffect(() => {
    let on = true;
    let stream: MediaStream | undefined;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    const beep = () => now.current.sound && photoboothAudio.playCountdownBeep();

    async function run() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 960 }, ...(cameraId ? { deviceId: { exact: cameraId } } : { facingMode: 'user' }) } });
        if (!on || !video.current) return stop();
        video.current.srcObject = stream;
        await video.current.play();
      } catch {
        if (on) now.current.onNoCamera();
        return;
      }
      setMirror(stream.getVideoTracks()[0].getSettings().facingMode !== 'environment');
      setLive(true);
      const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      setCameras(devices.filter((d) => d.kind === 'videoinput' && d.deviceId).map((d) => d.deviceId));
      await nap(600);

      const { places: all, next: first } = now.current;
      for (const place of all.slice(all.indexOf(first))) {
        setNext(place);
        for (let n = COUNT_FROM; n > 0; n--) {
          setCount(n);
          beep();
          await nap(1000);
          if (!on || !video.current) return;
        }
        setCount(null);
        setFlash((f) => f + 1);
        if (now.current.sound) photoboothAudio.playShutterSound();
        now.current.onPhoto(place, still(video.current, now.current.mirror));
        await nap(1200);
        if (!on) return;
      }
      now.current.onDone();
    }
    void run();
    return () => {
      on = false;
      setLive(false);
      setCount(null);
      stop();
    };
  }, [cameraId]);

  const tool = 'w-12 h-12 grid place-items-center rounded-xl bg-black/65 cursor-pointer';
  return (
    <div className={`${wide} py-5 grid justify-center gap-5 lg:grid-cols-[minmax(0,calc((100svh-3rem)*4/3))_11.5rem] lg:gap-8`}>
      <div className="relative aspect-[4/3] overflow-hidden rounded-[1.4rem] bg-stage-2">
        {/* The camera's live picture has no sound, so there is nothing to caption. */}
        <video ref={video} muted playsInline className={`w-full h-full object-cover transition-opacity ${mirror ? '-scale-x-100' : ''} ${live ? '' : 'opacity-0'}`} />
        {!live && (
          <p role="status" className="absolute inset-0 grid place-content-center poster text-[2.2rem]">
            {copy.allow}
          </p>
        )}
        <div className="absolute top-4 sm:top-6 inset-x-0 grid justify-items-center pointer-events-none origin-top max-sm:scale-[0.6]">
          {count !== null && <Countdown left={count} from={COUNT_FROM} />}
          {count === null && flash > 0 && <Shout key={flash}>{copy.words[(flash - 1) % copy.words.length]}</Shout>}
        </div>
        {flash > 0 && <div key={flash} className="absolute inset-0 bg-white animate-flash pointer-events-none motion-reduce:hidden" />}
        <div className="absolute right-3 bottom-3 flex gap-2">
          <button type="button" aria-label={copy.sound} title={copy.sound} aria-pressed={sound} onClick={() => setSound(!sound)} className={tool}>
            {sound ? <Volume2 className="w-6 h-6" /> : <VolumeX className="w-6 h-6" />}
          </button>
          {cameras.length > 1 && (
            <button
              type="button"
              aria-label={copy.turn}
              title={copy.turn}
              onClick={() => {
                const used = (video.current?.srcObject as MediaStream | null)?.getVideoTracks()[0]?.getSettings().deviceId;
                setCameraId(cameras[(cameras.indexOf(used ?? '') + 1) % cameras.length]);
              }}
              className={tool}
            >
              <SwitchCamera className="w-6 h-6" />
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-4 content-start">
        <h1 tabIndex={-1} aria-live="polite" className="poster text-[2.2rem] outline-none">
          {copy.pose(next + 1, SHOTS)}
        </h1>
        <ol className="grid grid-cols-4 gap-2 p-2 bg-white lg:grid-cols-1 lg:gap-3 lg:p-3 lg:pb-12">
          {photos.map((photo, i) => (
            <li key={i} className={`aspect-[4/3] overflow-hidden grid place-items-center poster text-[1.8rem] ${i === next ? 'bg-accent text-white outline-3 outline-accent' : 'bg-paper-line text-ink'}`}>
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={photo.length} src={photo} alt={copy.photo(i + 1)} className="w-full h-full object-cover animate-pop-in motion-reduce:animate-none" />
              ) : (
                i + 1
              )}
            </li>
          ))}
        </ol>
        <button type="button" onClick={onBack} className={`${buttonLook('stage')} justify-self-start`}>
          {copy.back}
        </button>
      </div>
    </div>
  );
}

interface StripChoices {
  frameId: string;
  filter: string;
  stickers: StickerItem[][];
  text: string;
}
const NEW_STRIP: StripChoices = { frameId: 'white', filter: 'none', stickers: Array(SHOTS).fill([]), text: 'QuickPic' };

interface DecorateProps {
  lang: Lang;
  photos: (string | null)[];
  strip: StripChoices;
  /** Why a photo couldn't be retaken. */
  trouble: string | null;
  onChange: (change: Partial<StripChoices>) => void;
  onRetake: (index: number) => void;
  onOver: () => void;
}

function Decorate({ lang, photos, strip, trouble, onChange, onRetake, onOver }: DecorateProps) {
  const copy = COPY[lang];
  const [at, setAt] = useState(0);
  const [stickerId, setStickerId] = useState<string | null>(null);
  const [tab, setTab] = useState<'frame' | 'filters' | 'stickers'>('frame');
  const [note, setNote] = useState('');

  const frames = stripFrames(lang);
  const frame = frames.find((f) => f.id === strip.frameId) ?? frames[0];
  const slot = frame.slots[at];
  const looks: Record<string, SlotAdjustment> = Object.fromEntries(frame.slots.map((s, i) => [s.id, { slotId: s.id, photoIndex: i, filter: strip.filter, stickers: strip.stickers[i] }]));
  const footer = { title: strip.text, date: new Date().toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) };
  const file = useStripFile(photos.map((p) => p ?? ''), frame, looks, footer);
  const setStickers = (list: StickerItem[]) => onChange({ stickers: strip.stickers.map((s, i) => (i === at ? list : s)) });

  const give = async (how: 'save' | 'share') => {
    setNote('');
    try {
      const picture = await file();
      if (how === 'save') {
        saveBlob(picture, FILE_NAME);
        setNote(copy.saved);
      } else await navigator.share({ files: [picture] });
    } catch (e) {
      // Closing the share sheet is no failure.
      if (!(e instanceof DOMException && e.name === 'AbortError')) setNote(copy.failed);
    }
  };
  const canShare = typeof navigator !== 'undefined' && Boolean(navigator.canShare?.({ files: [new File([], FILE_NAME, { type: 'image/jpeg' })] }));

  return (
    <div className={`${wide} py-7 grid gap-6`}>
      <h1 tabIndex={-1} className="poster text-[clamp(2.2rem,4vw,3rem)] outline-none">
        {copy.decorate}
      </h1>
      <div className="grid gap-x-5 gap-y-6 items-start grid-cols-[minmax(0,3fr)_minmax(0,7fr)] lg:gap-x-9 lg:grid-cols-[minmax(0,max(9rem,min(13rem,calc((100svh-15rem)/3))))_minmax(0,1fr)_25rem]">
        <FramePreview
          template={frame}
          photos={photos}
          adjustments={looks}
          footer={footer}
          width="100%"
          selectedSlotId={slot.id}
          onSlotClick={(id) => {
            setAt(frame.slots.findIndex((s) => s.id === id));
            setStickerId(null);
          }}
        />
        <div className="grid gap-5 justify-items-start">
          <div className="relative w-full" style={{ aspectRatio: (slot.width / slot.height) * frameAspect(frame) }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photos[at] ?? undefined} alt={copy.photo(at + 1)} className="w-full h-full object-cover" style={{ filter: filterCss(strip.filter) }} />
            <StickerCanvasLayer key={at} stickers={strip.stickers[at]} onChange={setStickers} selectedId={stickerId} onSelect={setStickerId} removeLabel={copy.remove} />
          </div>
          <button type="button" onClick={() => onRetake(at)} className="h-11 inline-flex items-center gap-2.5 text-[1.1rem] font-medium cursor-pointer hover:underline underline-offset-[0.3em]">
            <RotateCcw className="w-5 h-5" aria-hidden /> {copy.retake}
          </button>
          {trouble && (
            <p role="alert" className="text-[1.05rem] leading-[1.45] text-stage-muted">
              {trouble}
            </p>
          )}
        </div>

        <div className="col-span-2 lg:col-span-1 grid gap-5">
          <Tabs
            value={tab}
            options={[
              ['frame', copy.frame],
              ['filters', copy.filters],
              ['stickers', copy.stickers],
            ]}
            onChange={setTab}
          />
          {tab === 'frame' && (
            <div className="grid gap-6">
              <div className="grid grid-cols-6 gap-2">
                {frames.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-label={f.name}
                    title={f.name}
                    aria-pressed={f === frame}
                    onClick={() => onChange({ frameId: f.id })}
                    className={`p-1.5 rounded-xl cursor-pointer ${f === frame ? 'bg-white' : 'bg-stage-3 hover:bg-stage-line'}`}
                  >
                    <FramePreview template={f} photos={photos} width="100%" />
                  </button>
                ))}
              </div>
              <label className="grid gap-2 text-[1.1rem] font-medium">
                {copy.text}
                <input
                  value={strip.text}
                  maxLength={24}
                  onChange={(e) => onChange({ text: e.target.value })}
                  className="h-14 px-4 rounded-xl bg-stage-3 border-2 border-stage-line text-[1.25rem] font-semibold focus:border-white outline-none"
                />
              </label>
            </div>
          )}
          {tab === 'filters' && <FilterChoices filters={BUILT_IN_FILTERS} picked={strip.filter} photo={photos[at]} language={lang} onPick={(filter) => onChange({ filter })} className="grid-cols-4 sm:grid-cols-5 lg:grid-cols-4" />}
          {tab === 'stickers' && (
            <StickerChoices
              onPick={(content) => {
                const sticker = newSticker(content, strip.stickers[at]);
                setStickers([...strip.stickers[at], sticker]);
                setStickerId(sticker.id);
              }}
              className=""
              emojiClassName="grid-cols-7 sm:grid-cols-9 lg:grid-cols-7 text-[1.7rem]"
            />
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={onOver} className={`${buttonLook('stage')} mr-auto`}>
          {copy.over}
        </button>
        <p role="status" className="text-[1.1rem]">
          {note}
        </p>
        {canShare && (
          <button type="button" onClick={() => void give('share')} className={buttonLook('stage')}>
            <Share2 className="w-6 h-6" aria-hidden /> {copy.share}
          </button>
        )}
        <button type="button" onClick={() => void give('save')} className={buttonLook('main')}>
          <Download className="w-6 h-6" aria-hidden /> {copy.save}
        </button>
      </div>
    </div>
  );
}

/** The finished strip as a file. It is drawn a moment after the last change: phones only let a page share right after a tap. */
function useStripFile(...strip: Parameters<typeof renderStrip>): () => Promise<File> {
  const [photos, frame, looks, footer] = strip;
  const made = useRef<{ key: string; file: Promise<File> } | null>(null);
  // The end of a photo and its length tell it from any other.
  const key = JSON.stringify([frame.id, looks, footer, photos.map((p) => p.length + p.slice(-60))]);
  const make = () => {
    if (made.current?.key !== key) {
      const file = renderStrip(photos, frame, looks, footer).then(async (url) => new File([await (await fetch(url)).blob()], FILE_NAME, { type: 'image/jpeg' }));
      // A failed one is drawn again on the next try.
      file.catch(() => (made.current = null));
      made.current = { key, file };
    }
    return made.current.file;
  };
  const latest = useRef(make);
  useEffect(() => {
    latest.current = make;
  });
  useEffect(() => {
    const id = setTimeout(() => void latest.current().catch(() => {}), 500);
    return () => clearTimeout(id);
  }, [key]);
  return make;
}
