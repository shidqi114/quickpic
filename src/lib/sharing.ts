// The owner's look for the guest gallery (/g/[id]) and the booth's consent text.
// Pure module: unit tests import it directly.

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

export const DEFAULT_LOOK: Omit<SharingLook, 'ownerId'> = {
  background: '#ffffff',
  text: '#111111',
  accent: '#1a4be0',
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

export const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

export function toSharingLook(raw: Record<string, unknown> | null | undefined): SharingLook | null {
  if (!raw || typeof raw.ownerId !== 'string') return null;
  const font = GALLERY_FONTS.includes(raw.font as GalleryFont) ? (raw.font as GalleryFont) : DEFAULT_LOOK.font;
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  return {
    ownerId: raw.ownerId,
    background: isHex(raw.background) ? raw.background : DEFAULT_LOOK.background,
    text: isHex(raw.text) ? raw.text : DEFAULT_LOOK.text,
    accent: isHex(raw.accent) ? raw.accent : DEFAULT_LOOK.accent,
    font,
    logoUrl: str(raw.logoUrl),
    consentText: str(raw.consentText),
    instagram: str(raw.instagram),
    tiktok: str(raw.tiktok),
    reviewUrl: str(raw.reviewUrl) && isHttp(str(raw.reviewUrl)!) ? str(raw.reviewUrl) : undefined,
    askReview: raw.askReview === true,
  };
}

/** Relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** White or near-black, whichever reads better on `hex`. */
export function inkOn(hex: string): string {
  return luminance(hex) > 0.4 ? '#111111' : '#ffffff';
}

/** CSS variables that re-colour the gallery's paper theme. */
export function lookVars(look: Omit<SharingLook, 'ownerId'>): Record<string, string> {
  const mix = (pct: number) => `color-mix(in srgb, ${look.text} ${pct}%, ${look.background})`;
  return {
    '--color-paper': look.background,
    '--color-ink': look.text,
    '--color-muted': mix(62),
    '--color-paper-surface': mix(6),
    '--color-paper-line': mix(12),
    '--color-paper-control': mix(24),
    '--color-accent': look.accent,
    '--color-accent-press': `color-mix(in srgb, ${look.accent} 82%, #000)`,
    '--on-accent': inkOn(look.accent),
    fontFamily: FONT_STACK[look.font],
  };
}
