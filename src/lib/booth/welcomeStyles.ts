/**
 * Five looks for the start screen. They change layout and treatment, not the
 * brand colours: those come from the booth's accent, backdrop and ink.
 * Pure module: unit tests import it directly.
 */
export interface WelcomeStyle {
  id: string;
  label: { en: string; id: string };
  align: 'center' | 'left';
  /** Where the text block sits. */
  place: 'bottom' | 'middle';
  scrim: 'gradient' | 'panel' | 'none' | 'light';
  button: 'solid' | 'outline' | 'pill';
  caps: boolean;
}

export const WELCOME_STYLES: WelcomeStyle[] = [
  { id: 'soft', label: { en: 'Soft', id: 'Lembut' }, align: 'center', place: 'bottom', scrim: 'gradient', button: 'solid', caps: false },
  { id: 'canvas', label: { en: 'Canvas', id: 'Kanvas' }, align: 'center', place: 'middle', scrim: 'panel', button: 'solid', caps: false },
  { id: 'minimal', label: { en: 'Minimal', id: 'Minimal' }, align: 'left', place: 'bottom', scrim: 'none', button: 'outline', caps: false },
  { id: 'editorial', label: { en: 'Editorial', id: 'Editorial' }, align: 'left', place: 'middle', scrim: 'light', button: 'solid', caps: true },
  { id: 'clear', label: { en: 'Clear', id: 'Jernih' }, align: 'center', place: 'bottom', scrim: 'none', button: 'pill', caps: false },
];

/** Unknown ids (including the old neon, gold and retro themes) fall back to Soft. */
export function welcomeStyleOf(id: string | undefined): WelcomeStyle {
  return WELCOME_STYLES.find((s) => s.id === id) ?? WELCOME_STYLES[0];
}

/** Accent hover colour: the accent pulled toward black. */
export function pressColor(hex: string, amount = 0.22): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (v: number) => Math.round(v * (1 - amount)).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}
