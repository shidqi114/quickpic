/**
 * The parts of an event a booth needs, as synced booth fields.
 * Pure module: unit tests import it directly.
 */
import { setField, type FieldMap } from './settings.ts';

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

/** Fields that make a booth run `event`: its id, mode and start screen look. */
export function eventLookFields(event: EventLook, at = Date.now()): FieldMap {
  let f: FieldMap = {};
  f = setField(f, 'activeEventId', event.id, at);
  f = setField(f, 'mode', event.operatingMode === 'regular' ? 'regular' : 'event', at);
  f = setField(f, 'eventTitle', event.title?.trim() || event.name, at);
  f = setField(f, 'eventSubtitle', event.subtitle?.trim() ?? '', at);
  f = setField(f, 'logoUrl', event.logoUrl ?? '', at);
  f = setField(f, 'startLabel', event.startLabel?.trim() ?? '', at);
  f = setField(f, 'backgroundUrl', event.backgroundUrl ?? '', at);
  f = setField(f, 'frameIds', event.frameIds ?? [], at);
  f = setField(f, 'filterIds', event.filterIds ?? [], at);
  return f;
}

/** Frames a guest may pick. Unknown ids are ignored; if none match, all frames stay. */
export function framesFor<T extends { id: string }>(frames: T[], ids: string[]): T[] {
  if (!ids.length) return frames;
  const picked = frames.filter((f) => ids.includes(f.id));
  return picked.length ? picked : frames;
}
