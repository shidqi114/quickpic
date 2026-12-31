/**
 * Order of guest screens for each flow.
 * Pure module: unit tests import it directly.
 */
import { MAX_UNLIMITED, type BoothConfig } from './settings.ts';

export type FlowStep = 'CAMERA_SESSION' | 'FRAME_PICK' | 'PHOTO_PICK_SLOTS';
type Flow = BoothConfig['flow'];

const ORDER: Record<Flow, FlowStep[]> = {
  photo_first: ['CAMERA_SESSION', 'FRAME_PICK', 'PHOTO_PICK_SLOTS'],
  frame_first: ['FRAME_PICK', 'CAMERA_SESSION', 'PHOTO_PICK_SLOTS'],
  unlimited: ['CAMERA_SESSION', 'FRAME_PICK', 'PHOTO_PICK_SLOTS'],
};

export const flowOrder = (flow: Flow): FlowStep[] => ORDER[flow] ?? ORDER.photo_first;

/** First screen after payment (or after Start in event mode). */
export const firstStep = (flow: Flow): FlowStep => flowOrder(flow)[0];

/** Screen after `from`, or 'SPLIT_FRAME_EDITOR' when the picking is done. */
export function stepAfter(flow: Flow, from: FlowStep): FlowStep | 'SPLIT_FRAME_EDITOR' {
  const o = flowOrder(flow);
  const i = o.indexOf(from);
  return i >= 0 && i < o.length - 1 ? o[i + 1] : 'SPLIT_FRAME_EDITOR';
}

/** Screen before `from`, or 'WELCOME' at the start. */
export function stepBefore(flow: Flow, from: FlowStep): FlowStep | 'WELCOME' {
  const o = flowOrder(flow);
  const i = o.indexOf(from);
  return i > 0 ? o[i - 1] : 'WELCOME';
}

/** How many photos the camera takes: the booth's shot count, or up to the cap when unlimited. An old photo needs a place too. */
export const shotsAllowed = (c: Pick<BoothConfig, 'flow' | 'shotCount' | 'unlimitedMax' | 'thenNow'>) =>
  c.flow === 'unlimited' ? Math.min(c.unlimitedMax, MAX_UNLIMITED - (c.thenNow ? 1 : 0)) : c.shotCount;
