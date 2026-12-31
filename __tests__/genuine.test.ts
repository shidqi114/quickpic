import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOME_COOKIE, isFromUs, sampleStamp } from '../src/lib/booth/genuine.ts';

test('a page from our server has the cookie that came with it, among others', () => {
  assert.ok(isFromUs(`${HOME_COOKIE}=1`));
  assert.ok(isFromUs(`a=b; ${HOME_COOKIE}=1; c=d`));
});

test('a copy on another server has none', () => {
  for (const cookies of ['', 'a=b', `x${HOME_COOKIE}=1`, `${HOME_COOKIE}=`, `${HOME_COOKIE}=10`]) assert.ok(!isFromUs(cookies), cookies);
});

test('a copy says so on its strips in both languages', () => {
  assert.match(sampleStamp('en'), /SAMPLE/);
  assert.match(sampleStamp('id'), /CONTOH/);
});
