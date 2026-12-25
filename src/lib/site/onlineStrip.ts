import { FRAME_TEMPLATES } from '@/lib/constants';
import type { FrameTemplate } from '@/types/photobooth';
import type { Lang } from './pages';

/** The strips of the online photobooth: the app's own with four windows, on papers of our colours. */
const WINDOWS = FRAME_TEMPLATES.find((f) => f.layout === 'strip-4')!;

const PAPERS: Array<{ id: string; name: Record<Lang, string>; paper: string; ink: string }> = [
  { id: 'white', name: { en: 'White', id: 'Putih' }, paper: '#ffffff', ink: '#111111' },
  { id: 'black', name: { en: 'Black', id: 'Hitam' }, paper: '#111111', ink: '#ffffff' },
  { id: 'blue', name: { en: 'Blue', id: 'Biru' }, paper: '#1a4be0', ink: '#ffffff' },
  { id: 'pink', name: { en: 'Pink', id: 'Merah muda' }, paper: '#ffb3cc', ink: '#111111' },
  { id: 'yellow', name: { en: 'Yellow', id: 'Kuning' }, paper: '#ffc21a', ink: '#111111' },
  { id: 'green', name: { en: 'Green', id: 'Hijau' }, paper: '#0f6b4c', ink: '#ffffff' },
];

export const stripFrames = (lang: Lang): FrameTemplate[] =>
  // The border has the colour of the paper, so it doesn't show.
  PAPERS.map(({ id, name, paper, ink }) => ({ ...WINDOWS, id, name: name[lang], backgroundColor: paper, accentColor: paper, textColor: ink }));

/** Photos in a strip. */
export const SHOTS = WINDOWS.slotCount;
