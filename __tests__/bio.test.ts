import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanLinks, linkProblem, normalizeSlug, shownLinks, slugProblem, toBioPage, typedSlug } from '../src/lib/bio.ts';

test('slugs are lowercase, dashed and capped', () => {
  assert.equal(normalizeSlug('  Kopi Kita_Bandung! '), 'kopi-kita-bandung');
  assert.equal(normalizeSlug('--a--b--'), 'a-b');
  assert.equal(normalizeSlug('x'.repeat(50)).length, 30);
});

test('a hyphen may stay at the end while typing', () => {
  assert.equal(typedSlug('Kopi '), 'kopi-');
  assert.equal(typedSlug('kopi-k'), 'kopi-k');
  assert.equal(typedSlug('-kopi'), 'kopi');
});

test('a row says what is missing; an empty one is fine', () => {
  assert.equal(linkProblem({ label: '', url: '' }), null);
  assert.equal(linkProblem({ label: 'Menu', url: 'kopikita.id' }), null);
  assert.equal(linkProblem({ label: '', url: 'kopikita.id' }), 'label');
  assert.equal(linkProblem({ label: 'Menu', url: '' }), 'link');
  assert.equal(linkProblem({ label: 'Menu', url: 'javascript:alert(1)' }), 'link');
});

test('short and reserved slugs are refused', () => {
  assert.equal(slugProblem('ab'), 'short');
  assert.equal(slugProblem('dashboard'), 'reserved');
  assert.equal(slugProblem('kopi-kita'), null);
});

test('links need a label and an http(s) address; bare domains get https', () => {
  const l = cleanLinks([
    { label: 'Menu', url: 'kopikita.id/menu' },
    { label: 'WA', url: 'https://wa.me/62812' },
    { label: 'Bad', url: 'javascript:alert(1)' },
    { label: '', url: 'https://x.test' },
    { label: 'No url', url: '' },
  ]);
  assert.deepEqual(l, [{ label: 'Menu', url: 'https://kopikita.id/menu' }, { label: 'WA', url: 'https://wa.me/62812' }]);
});

test('Instagram and TikTok follow the links, unless a link already goes there', () => {
  const own = [{ label: 'IG', url: 'https://www.instagram.com/Kopi.Kita/?hl=id' }];
  assert.deepEqual(shownLinks(own, { instagram: '@kopi.kita', tiktok: 'kopikita' }), [...own, { label: 'TikTok', url: 'https://www.tiktok.com/@kopikita' }]);
  assert.deepEqual(shownLinks([], { instagram: '@kopi.kita' }), [{ label: 'Instagram', url: 'https://instagram.com/kopi.kita' }]);
  assert.deepEqual(shownLinks(own, null), own);
});

test('a stored page without an owner is ignored', () => {
  assert.equal(toBioPage({ slug: 'kopi' }), null);
  assert.deepEqual(toBioPage({ ownerId: 'o1', title: ' Kopi ', links: [{ label: 'A', url: 'https://a.test' }] }, 'Kopi-Kita'), { slug: 'kopi-kita', ownerId: 'o1', title: 'Kopi', links: [{ label: 'A', url: 'https://a.test' }] });
});
