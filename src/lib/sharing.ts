// The owner's look for the guest gallery (/g/[id]) and the booth's consent text.
// Pure module: unit tests import it directly.
import { inkOn, isColor, mix, pressColor, seenOn } from './color.ts';

export type GalleryFont = 'display' | 'sans' | 'serif' | 'mono';
export const GALLERY_FONTS: GalleryFont[] = ['display', 'sans', 'serif', 'mono'];

export const FONT_STACK: Record<GalleryFont, string> = {
  display: '"Bricolage Grotesque", system-ui, sans-serif',
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, Menlo, Consolas, monospace',
};

export interface SharingLook {
  ownerId: string;
  background: string;
  text: string;
  accent: string;
  font: GalleryFont;
  logoUrl?: string;
  /** Replaces the booth's "May we feature your photo" line. */
  consentText?: string;
  /** Handles or links; shown on the guest page. */
  instagram?: string;
  tiktok?: string;
  /** Google Maps review address. Shown as a button when `askReview` is on. */
  reviewUrl?: string;
  askReview?: boolean;
}

/** QuickPic blue, like the photobox's last screen. */
export const DEFAULT_LOOK: Omit<SharingLook, 'ownerId'> = {
  background: '#1a4be0',
  text: '#ffffff',
  accent: '#ffffff',
  font: 'display',
};

/** http(s) address only: it is put in a link guests tap. */
export const isHttp = (v: string) => /^https?:\/\/[^\s]+$/i.test(v);

/** `@name`, `name` or a full address to a profile link on `site`. */
export function profileUrl(site: 'instagram' | 'tiktok', value: string | undefined): string | null {
  const v = (value ?? '').trim();
  if (!v) return null;
  if (isHttp(v)) return v;
  const name = v.replace(/^@/, '').replace(/[^A-Za-z0-9._]/g, '');
  if (!name) return null;
  return site === 'instagram' ? `https://instagram.com/${name}` : `https://www.tiktok.com/@${name}`;
}

export function toSharingLook(raw: Record<string, unknown> | null | undefined): SharingLook | null {
  if (!raw || typeof raw.ownerId !== 'string') return null;
  const font = GALLERY_FONTS.includes(raw.font as GalleryFont) ? (raw.font as GalleryFont) : DEFAULT_LOOK.font;
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  return {
    ownerId: raw.ownerId,
    background: isColor(raw.background) ? raw.background : DEFAULT_LOOK.background,
    text: isColor(raw.text) ? raw.text : DEFAULT_LOOK.text,
    accent: isColor(raw.accent) ? raw.accent : DEFAULT_LOOK.accent,
    font,
    logoUrl: str(raw.logoUrl),
    consentText: str(raw.consentText),
    instagram: str(raw.instagram),
    tiktok: str(raw.tiktok),
    reviewUrl: str(raw.reviewUrl) && isHttp(str(raw.reviewUrl)!) ? str(raw.reviewUrl) : undefined,
    askReview: raw.askReview === true,
  };
}

/** CSS variables that re-colour the gallery's paper theme. */
export function lookVars(look: Omit<SharingLook, 'ownerId'>): Record<string, string> {
  const tint = (share: number) => mix(look.background, look.text, share);
  const accent = seenOn(look.background, look.accent, look.text);
  return {
    '--color-paper': look.background,
    '--color-ink': look.text,
    '--color-muted': tint(0.7),
    '--color-paper-surface': tint(0.06),
    '--color-paper-line': tint(0.12),
    '--color-paper-control': tint(0.24),
    '--color-accent': accent,
    // A button in the colour of the text takes its edge from the page.
    '--color-accent-press': accent.toLowerCase() === look.text.toLowerCase() ? mix(accent, look.background, 0.35) : pressColor(accent),
    '--color-accent-ink': inkOn(accent),
    fontFamily: FONT_STACK[look.font],
  };
}
