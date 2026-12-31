import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CLOCK_FAIL_MS,
  CLOCK_WARN_MS,
  PAPER_WARN_PRINTS,
  diagnose,
  estimatePaper,
  isAutoFix,
  summarize,
  type Check,
  type CheckId,
  type Snapshot,
} from '../src/lib/booth/troubleshoot.ts';

/** A booth with nothing wrong: online, paired, hardware all healthy. */
function healthy(over: Partial<Snapshot> = {}): Snapshot {
  return {
    online: true,
    clockOffsetMs: 0,
    paired: true,
    cloudReachable: true,
    settingsPending: 0,
    isElectron: true,
    serviceReachable: true,
    printEnabled: true,
    printer: 'ready',
    camera: { preferDslr: true, dslrConnected: true, webcamCount: 1 },
    uploadsWaiting: 0,
    uploadsStuck: false,
    outboxWaiting: 0,
    failedPrints: 0,
    storage: { persisted: true, usageRatio: 0.1 },
    hasPin: true,
    rollSize: 0,
    printsSinceReload: 0,
    updateReady: false,
    ...over,
  };
}

const find = (checks: Check[], id: CheckId) => checks.find((c) => c.id === id)!;

test('a healthy booth reports no problems but still shows every check', () => {
  const checks = diagnose(healthy());
  const sum = summarize(checks);
  assert.equal(sum.healthy, true);
  assert.equal(sum.worst, 'ok');
  assert.equal(sum.fail, 0);
  assert.equal(sum.warn, 0);
  // One row per check id, nothing missing.
  const ids = new Set(checks.map((c) => c.id));
  for (const id of ['internet', 'cloud', 'service', 'pairing', 'camera', 'printer', 'clock', 'settings', 'uploads', 'outbox', 'failedPrints', 'storage', 'pin', 'update', 'paper'] as CheckId[]) {
    assert.ok(ids.has(id), `missing check: ${id}`);
  }
});

test('offline fails internet and skips the cloud check', () => {
  const checks = diagnose(healthy({ online: false, cloudReachable: true }));
  assert.equal(find(checks, 'internet').status, 'fail');
  assert.equal(find(checks, 'internet').fix, 'recheck');
  // Cloud can't be judged while offline.
  assert.equal(find(checks, 'cloud').status, 'skip');
});

test('cloud unreachable while online is a failure', () => {
  const checks = diagnose(healthy({ cloudReachable: false }));
  assert.equal(find(checks, 'cloud').status, 'fail');
});

test('worst problems sort to the top', () => {
  const checks = diagnose(healthy({ serviceReachable: false, printer: 'offline', uploadsWaiting: 3, uploadsStuck: true }));
  // The first check is a failure.
  assert.equal(checks[0].status, 'fail');
  // Fails come before warns come before oks.
  const ranks = checks.map((c) => ({ fail: 0, warn: 1, ok: 2, skip: 3 })[c.status]);
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
});

test('a DSLR booth whose camera is unplugged warns and offers a camera restart', () => {
  const checks = diagnose(healthy({ camera: { preferDslr: true, dslrConnected: false, webcamCount: 0 } }));
  const cam = find(checks, 'camera');
  assert.equal(cam.status, 'warn');
  assert.equal(cam.fix, 'restartCamera');
});

test('a webcam booth with no webcam warns without a camera restart', () => {
  const checks = diagnose(healthy({ camera: { preferDslr: false, dslrConnected: null, webcamCount: 0 } }));
  const cam = find(checks, 'camera');
  assert.equal(cam.status, 'warn');
  assert.equal(cam.fix, undefined);
});

test('camera is skipped when the hardware service is down (nothing to ask)', () => {
  const checks = diagnose(healthy({ serviceReachable: false }));
  assert.equal(find(checks, 'camera').status, 'skip');
  assert.equal(find(checks, 'service').status, 'fail');
  assert.equal(find(checks, 'service').fix, 'restartService');
});

test('printer states map to the right fix', () => {
  assert.equal(find(diagnose(healthy({ printer: 'stopped' })), 'printer').fix, 'clearPrintJobs');
  assert.equal(find(diagnose(healthy({ printer: 'offline' })), 'printer').fix, 'restartService');
  assert.equal(find(diagnose(healthy({ printer: 'missing' })), 'printer').fix, 'restartService');
  // Out of paper needs a human, so only a re-check.
  assert.equal(find(diagnose(healthy({ printer: 'paper' })), 'printer').fix, 'recheck');
  // Printing off: not the booth's problem to flag.
  assert.equal(find(diagnose(healthy({ printEnabled: false, printer: 'off' })), 'printer').status, 'skip');
});

test('clock thresholds warn then fail', () => {
  assert.equal(find(diagnose(healthy({ clockOffsetMs: 0 })), 'clock').status, 'ok');
  assert.equal(find(diagnose(healthy({ clockOffsetMs: CLOCK_WARN_MS + 1 })), 'clock').status, 'warn');
  assert.equal(find(diagnose(healthy({ clockOffsetMs: -(CLOCK_FAIL_MS + 1) })), 'clock').status, 'fail');
  assert.equal(find(diagnose(healthy({ clockOffsetMs: CLOCK_FAIL_MS + 1 })), 'clock').fix, 'syncClock');
});

test('settings and outbox only nag when online', () => {
  assert.equal(find(diagnose(healthy({ settingsPending: 2, online: true })), 'settings').status, 'warn');
  assert.equal(find(diagnose(healthy({ settingsPending: 2, online: false, cloudReachable: null })), 'settings').status, 'ok');
  assert.equal(find(diagnose(healthy({ outboxWaiting: 4, online: true })), 'outbox').fix, 'flushOutbox');
  assert.equal(find(diagnose(healthy({ outboxWaiting: 4, online: false, cloudReachable: null })), 'outbox').status, 'ok');
});

test('storage pressure and lost persistence both warn', () => {
  assert.equal(find(diagnose(healthy({ storage: { persisted: true, usageRatio: 0.95 } })), 'storage').fix, 'freeSpace');
  assert.equal(find(diagnose(healthy({ storage: { persisted: false, usageRatio: 0.2 } })), 'storage').fix, 'persistStorage');
});

test('estimatePaper predicts the roll running out', () => {
  assert.equal(estimatePaper(0, 100), null, 'off when no roll size');
  assert.equal(estimatePaper(700, 0)!.remaining, 700);
  assert.equal(estimatePaper(700, 0)!.status, 'ok');
  const low = estimatePaper(700, 700 - (PAPER_WARN_PRINTS - 5))!;
  assert.equal(low.status, 'warn');
  assert.ok(low.remaining < PAPER_WARN_PRINTS);
  const out = estimatePaper(700, 800)!;
  assert.equal(out.remaining, 0);
  assert.equal(out.status, 'fail');
});

test('paper check surfaces the prediction and a reload fix', () => {
  const checks = diagnose(healthy({ rollSize: 700, printsSinceReload: 695 }));
  const paper = find(checks, 'paper');
  assert.equal(paper.status, 'warn');
  assert.equal(paper.n, 5);
  assert.equal(paper.fix, 'paperReloaded');
  // No roll size configured: skipped.
  assert.equal(find(diagnose(healthy({ rollSize: 0 })), 'paper').status, 'skip');
});

test('fix-common collects only safe fixes, in run order, de-duplicated', () => {
  const checks = diagnose(
    healthy({
      clockOffsetMs: CLOCK_FAIL_MS + 1, // syncClock
      settingsPending: 1, // resync
      outboxWaiting: 1, // flushOutbox
      uploadsWaiting: 2,
      uploadsStuck: true, // retryUploads
      serviceReachable: false, // restartService
      updateReady: true, // installUpdate -> NOT auto
    })
  );
  const { fixable } = summarize(checks);
  assert.deepEqual(fixable, ['syncClock', 'resync', 'flushOutbox', 'retryUploads', 'restartService']);
  assert.ok(!fixable.includes('installUpdate'), 'installing an update is never automatic');
  assert.equal(isAutoFix('installUpdate'), false);
  assert.equal(isAutoFix('openPairing'), false);
  assert.equal(isAutoFix('paperReloaded'), false);
  assert.equal(isAutoFix('retryPrints'), false, 'reprinting owed prints is a deliberate staff action');
  assert.equal(isAutoFix('resync'), true);
});
