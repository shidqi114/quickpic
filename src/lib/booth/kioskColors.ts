// The booth's colours, from the three an Owner can set.
// Pure module: unit tests import it directly.
import { inkOn, mix, pressColor, seenOn } from '../color.ts';
import type { BoothConfig } from './settings.ts';

const BLUE = '#1a4be0';
const BLACK = '#111111';

/**
 * Working screens stand on the backdrop, black unless the Owner chose one. The start, consent, printing
 * and result screens "pop": they take the accent, or the Owner's backdrop. Text turns white or black, whichever reads better.
 */
export function kioskColors({ accentColor, backdropColor, inkColor }: Pick<BoothConfig, 'accentColor' | 'backdropColor' | 'inkColor'>): Record<`--${string}`, string> {
  const brand = accentColor || BLUE;
  const stage = backdropColor || BLACK;
  const stageInk = inkColor || inkOn(stage);
  const accent = seenOn(stage, brand, stageInk);
  const pop = backdropColor || brand;
  const popInk = backdropColor ? stageInk : inkOn(brand);
  // On the accent itself the button turns around: white on a dark colour, black on a light one.
  const button = backdropColor ? accent : popInk;
  return {
    '--color-accent': accent,
    '--color-accent-press': pressColor(accent),
    '--color-accent-ink': inkOn(accent),
    '--color-stage': stage,
    '--color-stage-ink': stageInk,
    '--brand': brand,
    '--pop': pop,
    '--pop-ink': popInk,
    '--pop-button': button,
    '--pop-button-ink': inkOn(button),
    '--pop-button-press': backdropColor ? pressColor(button) : mix(button, brand, 0.35),
  };
}
