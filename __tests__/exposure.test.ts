import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exposureBody, exposureLabel, needsResend, optionsFor, parseExposure, sameExposure, NO_EXPOSURE } from '../src/lib/hardware/exposure.ts';
import { toConfig } from '../src/lib/booth/settings.ts';

test('no camera or no choices means no controls', () => {
  assert.deepEqual(parseExposure({ available: false }), NO_EXPOSURE);
  assert.deepEqual(parseExposure({ available: true, choices: {} }), NO_EXPOSURE);
  assert.deepEqual(parseExposure(null), NO_EXPOSURE);
});

test('parses choices and current values', () => {
  const e = parseExposure({ available: true, source: 'camera', choices: { iso: ['Auto', '100', 400], aperture: ['8'] }, current: { iso: '100' } });
  assert.equal(e.source, 'camera');
  assert.deepEqual(e.choices, { iso: ['Auto', '100'], aperture: ['8'] });
  assert.deepEqual(e.current, { iso: '100' });
});

test('options leave out Auto and keep an earlier pick', () => {
  assert.deepEqual(optionsFor({ iso: ['Auto', '100', '200'] }, 'iso'), ['100', '200']);
  assert.deepEqual(optionsFor({ iso: ['100'] }, 'iso', '6400'), ['6400', '100']);
  assert.deepEqual(optionsFor({}, 'iso', '6400'), []);
});

test('labels and body', () => {
  assert.equal(exposureLabel('aperture', '5.6'), 'f/5.6');
  assert.equal(exposureLabel('shutter_speed', '1/125'), '1/125 s');
  assert.equal(exposureLabel('iso', '400'), '400');
  const body = exposureBody({ iso: '400', shutterSpeed: '', aperture: '8', whiteBalance: 'Daylight' });
  assert.deepEqual(body, { iso: '400', shutter_speed: '', aperture: '8', white_balance: 'Daylight' });
  const e = parseExposure({ available: true, choices: { iso: ['400'] }, current: { iso: '400', shutter_speed: '', aperture: '8', white_balance: 'Daylight' } });
  assert.equal(needsResend(e, body), false);
  assert.equal(needsResend({ ...e, current: { iso: '' } }, body), true);
  assert.equal(needsResend(NO_EXPOSURE, body), false);
});

test('same choices compare equal; current is ignored', () => {
  const a = parseExposure({ available: true, choices: { iso: ['100'] }, current: { iso: '' } });
  const b = parseExposure({ available: true, choices: { iso: ['100'] }, current: { iso: '100' } });
  assert.ok(sameExposure(a, b));
  assert.ok(!sameExposure(undefined, b));
});

test('booth config keeps exposure strings and defaults to camera', () => {
  assert.equal(toConfig({}).iso, '');
  assert.equal(toConfig({ iso: { v: '800', at: 1 }, aperture: { v: 8, at: 1 } }).iso, '800');
  assert.equal(toConfig({ aperture: { v: 8, at: 1 } }).aperture, '');
});
