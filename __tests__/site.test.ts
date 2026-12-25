import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { homeFacts, languagesOf, pageFacts, pageMeta } from '../src/lib/site/meta.ts';
import { LANGS, PAGE_KEYS, PAGES, pathOf } from '../src/lib/site/pages.ts';
import { paperFor } from '../src/lib/site/paper.ts';
import { portableUrl, readInstaller } from '../src/lib/site/release.ts';

const root = new URL('..', import.meta.url);
const every = PAGE_KEYS.flatMap((key) => LANGS.map((lang) => ({ key, lang, path: pathOf(key, lang) })));

describe('the website’s pages', () => {
  it('has a file for every address, in both languages', () => {
    for (const { lang, path } of every) {
      const folder = lang === 'en' ? `(en)${path === '/' ? '' : path}` : path.slice(1);
      const file = new URL(`src/app/(site)/${folder}/page.tsx`, root);
      assert.ok(existsSync(file), path);
      const code = readFileSync(file, 'utf8');
      const { key } = every.find((p) => p.path === path)!;
      assert.match(code, new RegExp(`pageMeta\\('${key}', '${lang}'\\)`), path);
      assert.match(code, new RegExp(`lang="${lang}"`), path);
    }
  });

  it('gives every page its own address, title and description, short enough to be shown whole', () => {
    const same = (list: string[]) => list.length - new Set(list).size;
    assert.equal(same(every.map((p) => p.path)), 0);
    assert.equal(same(every.map(({ key, lang }) => PAGES[key].title[lang])), 0);
    assert.equal(same(every.map(({ key, lang }) => PAGES[key].description[lang])), 0);
    for (const { key, lang, path } of every) {
      assert.ok(PAGES[key].title[lang].length <= 60, `${path}: title of ${PAGES[key].title[lang].length}`);
      assert.ok(PAGES[key].description[lang].length <= 160, `${path}: description of ${PAGES[key].description[lang].length}`);
      assert.ok(PAGES[key].title[lang].includes('QuickPic'), path);
    }
  });

  it('points each page at itself and at the other language', () => {
    for (const { key, lang, path } of every) {
      const { alternates, openGraph } = pageMeta(key, lang);
      const languages = languagesOf(key);
      assert.ok(String(alternates?.canonical).endsWith(path), path);
      assert.equal(alternates?.canonical, languages[lang]);
      assert.equal(languages['x-default'], languages.en);
      assert.deepEqual(alternates?.languages, languages);
      assert.equal(openGraph?.url, alternates?.canonical);
    }
  });

  it('has the pictures that link previews and search engines are given', () => {
    const local = (url: string) => existsSync(new URL(`public${new URL(url, 'https://x.app').pathname}`, root));
    for (const { key, lang } of every) {
      const [image] = pageMeta(key, lang).openGraph?.images as Array<{ url: string }>;
      assert.ok(local(image.url), image.url);
    }
    for (const lang of LANGS) {
      const [, maker, app] = homeFacts(lang)['@graph'];
      assert.ok(local((maker as { logo: string }).logo));
      assert.ok(local((app as { screenshot: string }).screenshot));
    }
  });

  it('calls only the guides articles', () => {
    const kinds = (article: boolean) => pageFacts('equipment', 'en', article)['@graph'].map((f) => f['@type']);
    assert.deepEqual(kinds(true), ['BreadcrumbList', 'Article']);
    assert.deepEqual(kinds(false), ['BreadcrumbList']);
  });
});

describe('the newest installers', () => {
  const windows = `version: 0.2.0
files:
  - url: QuickPic-Photobooth-Setup-0.2.0.exe
    sha512: abc==
    size: 143512334
path: QuickPic-Photobooth-Setup-0.2.0.exe
sha512: abc==
releaseDate: '2026-12-25T03:12:44.102Z'
`;
  const mac = `version: 0.2.0
files:
  - url: QuickPic-Photobooth-0.2.0-arm64.zip
    sha512: abc==
    size: 150111222
  - url: QuickPic-Photobooth-0.2.0-arm64.dmg
    sha512: def==
    size: 155432100
path: QuickPic-Photobooth-0.2.0-arm64.zip
releaseDate: '2026-12-25T03:20:01.000Z'
`;

  it('reads the right file, its size and its day', () => {
    assert.deepEqual(readInstaller(windows, '.exe'), {
      url: 'https://github.com/shidqi114/quickpic/releases/download/v0.2.0/QuickPic-Photobooth-Setup-0.2.0.exe',
      version: '0.2.0',
      megabytes: 144,
      date: '2026-12-25',
    });
    assert.match(readInstaller(mac, '.dmg')!.url, /arm64\.dmg$/);
    assert.equal(readInstaller(mac, '.dmg')!.megabytes, 155);
  });

  it('says so when the list is missing or has no such file', () => {
    assert.equal(readInstaller('', '.exe'), null);
    assert.equal(readInstaller('Not Found', '.dmg'), null);
    assert.equal(readInstaller(windows, '.dmg'), null);
  });

  it('names the portable app as the build does', () => {
    const { build } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
    const name = build.portable.artifactName.replace('${version}', '0.2.0').replace('${ext}', 'exe');
    assert.ok(portableUrl(readInstaller(windows, '.exe')!).endsWith(`/v0.2.0/${name}`));
  });
});

describe('the paper calculator', () => {
  it('counts sheets, strips and events', () => {
    assert.deepEqual(paperFor({ hours: 4, sessions: 20, sheets: 1 }), { sheets: 80, strips: 160, events: 8, sets: 1 });
    assert.deepEqual(paperFor({ hours: 12, sessions: 30, sheets: 5 }), { sheets: 1800, strips: 3600, events: 0, sets: 3 });
    assert.equal(paperFor({ hours: 7, sessions: 20, sheets: 5 }).events, 1);
  });
});
