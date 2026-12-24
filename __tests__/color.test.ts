import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inkOn, isColor, pressColor } from '../src/lib/color.ts';

test('only #rrggbb is a colour', () => {
  assert.equal(isColor('#1a4be0'), true);
  assert.equal(isColor('#FF0066'), true);
  for (const v of ['#fff', 'red', '1a4be0', '#1a4be0 ', '', undefined, 5]) assert.equal(isColor(v), false, String(v));
});

test('text on a colour stays readable; a pressed button is darker', () => {
  assert.equal(inkOn('#ffffff'), '#111111');
  assert.equal(inkOn('#000000'), '#ffffff');
  assert.equal(pressColor('#646464', 0.5), '#323232');
  assert.equal(pressColor('not a colour'), 'not a colour');
});
