import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clientKind, isDecoy, previewWatermark } from '../src/lib/booth/genuine.ts';

test('the genuine desktop shell is always the real client', () => {
  assert.equal(clientKind({ genuineShell: true, backendConfigured: true }), 'genuine');
  // Even if a demo build somehow lacks the backend, the real shell is not a decoy.
  assert.equal(clientKind({ genuineShell: true, backendConfigured: false }), 'genuine');
});

test('a browser kiosk wired to the backend is the real client', () => {
  assert.equal(clientKind({ genuineShell: false, backendConfigured: true }), 'configured');
});

test('a copy with neither shell nor backend gets the decoy', () => {
  assert.equal(clientKind({ genuineShell: false, backendConfigured: false }), 'decoy');
  assert.equal(isDecoy({ genuineShell: false, backendConfigured: false }), true);
});

test('real clients are never the decoy', () => {
  assert.equal(isDecoy({ genuineShell: true, backendConfigured: true }), false);
  assert.equal(isDecoy({ genuineShell: false, backendConfigured: true }), false);
});

test('the watermark is non-empty in both languages', () => {
  assert.ok(previewWatermark('en').length > 0);
  assert.ok(previewWatermark('id').length > 0);
  assert.notEqual(previewWatermark('en'), previewWatermark('id'));
});
