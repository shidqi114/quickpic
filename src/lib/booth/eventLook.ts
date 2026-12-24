/**
 * What a booth takes over from a template: its id, mode and start screen look.
 * Pure module: unit tests import it directly.
 */
import type { BoothConfig } from './settings.ts';

export interface EventLook {
  id: string;
  name: string;
  operatingMode?: 'event' | 'regular';
  title?: string;
  subtitle?: string;
  logoUrl?: string;
  startLabel?: string;
  backgroundUrl?: string;
  frameIds?: string[];
  filterIds?: string[];
}

/** The settings that make a booth run a template. Without one the look is cleared and the mode stays. */
export function templateConfig(event: EventLook | undefined): Partial<BoothConfig> {
  return {
    activeEventId: event?.id ?? '',
    ...(event ? { mode: event.operatingMode === 'regular' ? 'regular' : 'event' } : {}),
    eventTitle: event?.title?.trim() || event?.name || '',
    eventSubtitle: event?.subtitle?.trim() ?? '',
    logoUrl: event?.logoUrl ?? '',
    startLabel: event?.startLabel?.trim() ?? '',
    backgroundUrl: event?.backgroundUrl ?? '',
    frameIds: event?.frameIds ?? [],
    filterIds: event?.filterIds ?? [],
  };
}

/** Frames a guest may pick. Unknown ids are ignored; if none match, all frames stay. */
export function framesFor<T extends { id: string }>(frames: T[], ids: string[]): T[] {
  if (!ids.length) return frames;
  const picked = frames.filter((f) => ids.includes(f.id));
  return picked.length ? picked : frames;
}
