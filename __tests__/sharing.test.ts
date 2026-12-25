import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inkOn } from '../src/lib/color.ts';
import { toSharingLook, lookVars, DEFAULT_LOOK } from '../src/lib/sharing.ts';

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
  assert.equal(vars['--color-accent-ink'], '#111111');
  assert.match(vars.fontFamily, /mono/i);
});

import { profileUrl, toSharingLook as toLook2 } from '../src/lib/sharing.ts';

test('social handles become profile links; odd input is cleaned', () => {
  assert.equal(profileUrl('instagram', '@quick.pic'), 'https://instagram.com/quick.pic');
  assert.equal(profileUrl('tiktok', 'quickpic'), 'https://www.tiktok.com/@quickpic');
  assert.equal(profileUrl('instagram', 'https://instagram.com/x'), 'https://instagram.com/x');
  assert.equal(profileUrl('instagram', 'javascript:alert(1)'), 'https://instagram.com/javascriptalert1');
  assert.equal(profileUrl('instagram', '   '), null);
  assert.equal(profileUrl('tiktok', undefined), null);
});

test('only an http(s) review link is kept', () => {
  assert.equal(toLook2({ ownerId: 'o', reviewUrl: 'javascript:alert(1)', askReview: true })?.reviewUrl, undefined);
  assert.equal(toLook2({ ownerId: 'o', reviewUrl: 'https://maps.app.goo.gl/x', askReview: true })?.reviewUrl, 'https://maps.app.goo.gl/x');
  assert.equal(toLook2({ ownerId: 'o' })?.askReview, false);
});
