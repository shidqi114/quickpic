/**
 * Genuine-client gate and decoy.
 *
 * The app can't stop someone copying client JavaScript — anyone can read a web
 * bundle. What it can do is make a copy worthless: a real booth needs the owner's
 * backend (Firebase) and a pairing issued from their dashboard, both enforced by
 * the server's rules, not by this code. A copied bundle with neither runs in demo
 * mode. This module names that state so the booth can serve a believable but
 * plainly-marked SAMPLE — the "false app" — instead of anything that could pass as
 * the genuine product.
 *
 * Real deployments are never the decoy: an owner on the desktop kiosk has the
 * genuine shell, and an owner on a browser kiosk (tablet) has the backend wired.
 *
 * Pure so unit tests import it directly; the browser signals are read by the caller.
 */

export interface ClientSignals {
  /** The owner's real backend is wired in this build (Firebase config present). */
  backendConfigured: boolean;
  /** Running inside the genuine desktop kiosk shell (the Electron bridge is present). */
  genuineShell: boolean;
}

export type ClientKind =
  | 'genuine' // the real desktop kiosk
  | 'configured' // a browser kiosk wired to the owner's backend
  | 'decoy'; // neither: a copy or a plain demo — gets the SAMPLE app

/** Which kind of client this is, from its signals. */
export function clientKind(s: ClientSignals): ClientKind {
  if (s.genuineShell) return 'genuine';
  if (s.backendConfigured) return 'configured';
  return 'decoy';
}

/** True when the client should be handed the decoy rather than the real experience. */
export function isDecoy(s: ClientSignals): boolean {
  return clientKind(s) === 'decoy';
}

/** The stamp drawn across a decoy strip, in the guest's language. */
export function previewWatermark(language: 'en' | 'id'): string {
  return language === 'id' ? 'CONTOH · pratinjau QuickPic' : 'SAMPLE · QuickPic preview';
}
