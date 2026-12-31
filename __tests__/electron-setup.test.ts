import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const load = createRequire(import.meta.url);
const { readConfig, changeConfig, isSettingUp } = load('../electron/config.js');
const { listenForCode } = load('../electron/browser-pairing.js');
const { whyNot, askPlainly } = load('../electron/internet.js');
const { tryPort } = load('../electron/program.js');
const { renderSetupPage } = load('../electron/setup-page.js');

const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'quickpic-'));
/** Without a proxy, and without following: what a browser gets at this address. */
const get = (url: string, headers = {}, method = 'GET') =>
  new Promise<{ status?: number; location?: string; body: string }>((resolve, reject) => {
    http
      .request(url, { headers, method }, (res) => {
        let body = '';
        res.on('data', (part) => (body += part));
        res.on('end', () => resolve({ status: res.statusCode, location: res.headers.location, body }));
      })
      .on('error', reject)
      .end();
  });

describe('what the desktop app remembers', () => {
  it('changes one thing and keeps the rest', () => {
    const at = folder();
    assert.deepEqual(readConfig(at), {});
    assert.ok(changeConfig(at, { appUrl: 'https://a.example/' }));
    assert.ok(changeConfig(at, { settingUp: false }));
    assert.deepEqual(readConfig(at), { appUrl: 'https://a.example/', settingUp: false });
  });

  it('a file that broke counts as empty', () => {
    const at = folder();
    for (const broken of ['', '{"appUrl":', 'null', '7']) {
      fs.writeFileSync(path.join(at, 'quickpic-config.json'), broken);
      assert.deepEqual(readConfig(at), {}, broken);
    }
  });

  it('says so when nothing can be saved', () => {
    const file = path.join(folder(), 'a-file');
    fs.writeFileSync(file, '');
    const { error } = console;
    console.error = () => {};
    assert.equal(changeConfig(path.join(file, 'below'), { settingUp: true }), false);
    console.error = error;
  });
});

describe('setting up starts with the first start', () => {
  it('and lasts until the photobox is ready, also over a restart', () => {
    const at = path.join(folder(), 'QuickPic');
    assert.equal(isSettingUp(at), true);
    fs.mkdirSync(path.join(at, 'Local Storage'));
    assert.equal(isSettingUp(at), true);
    changeConfig(at, { settingUp: false });
    assert.equal(isSettingUp(at), false);
  });

  it('a photobox that already worked when this came is not being set up', () => {
    const at = folder();
    fs.mkdirSync(path.join(at, 'Local Storage'));
    assert.equal(isSettingUp(at), false);
  });
});

describe('pairing through the browser of this computer', () => {
  const site = 'https://quickpic.example';

  it('takes the browser to the dashboard, and gets a code back once', async () => {
    const { url, code } = await listenForCode(site);
    const page = await get(url);
    const address = /location\.replace\("([^"]+)"\)/.exec(page.body)?.[1] ?? '';
    const next = new URL(address);
    assert.equal(next.origin + next.pathname, `${site}/dashboard/photobox/pair`);
    const { port, state } = Object.fromEntries(new URLSearchParams(next.hash.slice(1)));
    assert.equal(port, new URL(url).port);
    const back = await get(`${url}code?code=0123456789&state=${state}`);
    assert.deepEqual([back.status, back.location], [302, `${site}/dashboard/photobox`]);
    assert.equal(await code, '0123456789');
    await assert.rejects(get(url));
  });

  it('refuses a code from anywhere else', async () => {
    const { url, code, close } = await listenForCode(site);
    const state = /state=([0-9a-f]{32})/.exec((await get(url)).body)?.[1];
    for (const bad of ['code?code=0123456789', 'code?code=0123456789&state=0', `code?code=12&state=${state}`, `code?state=${state}`, 'other', '%'])
      assert.equal((await get(url + bad)).status, 404, bad);
    // Another website can give 127.0.0.1 a name of its own.
    assert.equal((await get(url, { Host: 'evil.example' })).status, 404);
    assert.equal((await get(`${url}code?code=0123456789&state=${state}`, {}, 'POST')).status, 404);
    close();
    assert.equal(await code, null);
  });
});

describe('why the website doesn’t come', () => {
  const site = 'https://quickpic.example/booth';
  const says = (status: number, location = '') => async () => ({ status, location });

  it('tells apart what a person can do something about', async () => {
    assert.equal(await whyNot(site, 'Error: net::ERR_INTERNET_DISCONNECTED', async () => null), 'offline');
    assert.equal(await whyNot(site, 'Error: net::ERR_CERT_DATE_INVALID', says(308, 'https://quickpic.example/')), 'clock');
    assert.equal(await whyNot(site, 'status 500', says(308, 'https://quickpic.example/')), 'site');
    // A mall's Wi-Fi answers in our place.
    assert.equal(await whyNot(site, '', says(200)), 'signin');
    assert.equal(await whyNot(site, '', says(302, 'http://10.0.0.1/login')), 'signin');
    assert.equal(await whyNot(site, '', says(302, 'https://quickpic.example.portal.net/')), 'signin');
  });

  it('asks without encryption, and doesn’t wait for ever', async () => {
    const server = http.createServer((_, res) => res.writeHead(308, { Location: 'https://quickpic.example/' }).end());
    const silent = net.createServer(() => {});
    const port = (s: net.Server) => (s.address() as net.AddressInfo).port;
    await Promise.all([server, silent].map((s) => new Promise<void>((go) => s.listen(0, '127.0.0.1', go))));
    assert.deepEqual(await askPlainly('127.0.0.1', port(server)), { status: 308, location: 'https://quickpic.example/' });
    assert.equal(await askPlainly('127.0.0.1', port(silent), 50), null);
    const closed = port(server);
    await new Promise((gone) => server.close(gone));
    assert.equal(await askPlainly('127.0.0.1', closed), null);
    silent.close();
  });
});

it('a port that another program has is noticed, and a free one found', async () => {
  const other = net.createServer().listen(0, '127.0.0.1');
  await new Promise((up) => other.once('listening', up));
  const { port } = other.address() as net.AddressInfo;
  assert.equal(await tryPort(port), null);
  const free = await tryPort(0);
  assert.ok(free && free !== port);
  other.close();
});

describe('the app’s own page', () => {
  const page = renderSetupPage({ url: 'https://a.example/"><script>' });

  it('works without internet, and keeps an address harmless', () => {
    assert.match(page, /src: url\(data:font\/woff2;base64,/);
    assert.match(page, /value="https:\/\/a\.example\/&quot;&gt;&lt;script&gt;"/);
    assert.doesNotMatch(page.replace(/value="[^"]*"/, ''), /https?:\/\/(?!<)/);
  });

  it('has steps and a way to act for every reason', () => {
    for (const language of ['en-US', 'id'])
      for (const reason of ['offline', 'signin', 'clock', 'site']) {
        const section = renderSetupPage({ url: 'https://a.example', language }).split(`data-reason="${reason}"`)[1].split('</section>')[0];
        assert.ok(section.match(/<li>/g)!.length >= 2, `${language} ${reason}`);
        assert.match(section, /<button type="button" data-door="\w+">/);
      }
  });

  it('speaks the computer’s language', () => {
    assert.match(page, /<html lang="en">[^]*No internet/);
    for (const language of ['id', 'id-ID']) assert.match(renderSetupPage({ url: '', language }), /<html lang="id">[^]*Tidak ada internet/);
    assert.match(renderSetupPage({ url: '', language: 'de' }), /<html lang="en">/);
  });

  it('can always be left by holding, and only by holding once the screen is locked', () => {
    const locked = renderSetupPage({ url: 'https://a.example', locked: true });
    for (const either of [page, locked]) assert.match(either, /<button id="exit" class="corner" type="button">Hold to exit<\/button>/);
    assert.match(page, />Open Wi-Fi settings</);
    assert.match(locked, />Hold: Open Wi-Fi settings</);
  });
});
