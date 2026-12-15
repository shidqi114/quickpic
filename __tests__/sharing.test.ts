import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toSharingLook, inkOn, lookVars, DEFAULT_LOOK } from '../src/lib/sharing.ts';

test('sharing look falls back to defaults for bad values', () => {
  const look = toSharingLook({ ownerId: 'o1', background: 'red', text: '#00000', accent: '#FF0066', font: 'comic', consentText: '  ' });
  assert.ok(look);
  assert.equal(look.background, DEFAULT_LOOK.background);
  assert.equal(look.text, DEFAULT_LOOK.text);
  assert.equal(look.accent, '#FF0066');
  assert.equal(look.font, DEFAULT_LOOK.font);
  assert.equal(look.consentText, undefined);
});

test('sharing look needs an owner', () => {
  assert.equal(toSharingLook({ background: '#ffffff' }), null);
  assert.equal(toSharingLook(null), null);
});

test('button text contrasts with the accent', () => {
  assert.equal(inkOn('#ffee00'), '#111111');
  assert.equal(inkOn('#1a4be0'), '#ffffff');
});

test('look variables recolour the gallery theme', () => {
  const vars = lookVars({ ...DEFAULT_LOOK, background: '#000000', text: '#ffffff', accent: '#ffee00', font: 'mono' });
  assert.equal(vars['--color-paper'], '#000000');
  assert.equal(vars['--color-ink'], '#ffffff');
  assert.equal(vars['--on-accent'], '#111111');
  assert.match(vars.fontFamily, /mono/i);
});
