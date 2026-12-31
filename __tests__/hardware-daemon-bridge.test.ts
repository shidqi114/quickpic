import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  fetchPrinterStatus,
  getHardwareDaemonUrl,
  printPicture,
  printTestSheet,
  triggerHardwareDslrCapture,
} from '../src/lib/hardware/daemon-client.ts';

const STRIP = 'data:image/jpeg;base64,/9j/4AAQ';
const DEAD = 'http://127.0.0.1:9';

describe('Hardware daemon client', () => {
  let server: http.Server;
  let url = '';
  let seen: { path: string; body: Record<string, unknown> }[] = [];
  let reply: { status: number; body: string; hang?: boolean } = { status: 200, body: '{}' };

  before(async () => {
    server = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        if (req.url === '/strip.jpg') return void res.end(Buffer.from([0xff, 0xd8, 0xff, 0x00]));
        seen.push({ path: req.url || '', body: raw ? JSON.parse(raw) : {} });
        if (reply.hang) return;
        res.writeHead(reply.status, { 'Content-Type': 'application/json' });
        res.end(reply.body);
      });
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(() => {
    server.closeAllConnections();
    server.close();
  });

  beforeEach(() => {
    seen = [];
    reply = { status: 200, body: '{}' };
  });

  const answer = (body: unknown, status = 200) => (reply = { status, body: JSON.stringify(body) });

  describe('printPicture', () => {
    const job = { printer: '', image: STRIP, copies: 3 };

    it('sends the names the daemon reads', async () => {
      answer({ status: 'sent', job_id: 'DNP-7', sheets: 2 });
      assert.deepEqual(await printPicture({ ...job, daemonUrl: url, printer: 'DNP_DS_RX1' }), { ok: true, jobId: 'DNP-7', sheets: 2 });
      assert.deepEqual(seen, [
        { path: '/printer/print', body: { image_url_or_base64: STRIP, copies: 3, printer: 'DNP_DS_RX1' } },
      ]);
    });

    it('sends the picture itself when the strip is already online', async () => {
      answer({ status: 'sent', job_id: '1' });
      await printPicture({ ...job, daemonUrl: url, image: `${url}/strip.jpg` });
      assert.equal(seen[0].body.image_url_or_base64, 'data:image/jpeg;base64,/9j/AA==');
    });

    it('says why a print failed', async () => {
      for (const reason of ['missing', 'offline', 'paper', 'stopped']) {
        answer({ status: 'failed', reason }, 503);
        assert.deepEqual(await printPicture({ ...job, daemonUrl: url }), { ok: false, reason });
      }
    });

    it('does not take an older daemon at its word', async () => {
      answer({ status: 'enqueued', job: { job_id: 'job_1' } });
      assert.deepEqual(await printPicture({ ...job, daemonUrl: url }), { ok: false, reason: 'error' });
    });

    it('fails without throwing when the daemon refuses, breaks, hangs or is off', async () => {
      const failed = { ok: false, reason: 'error' };
      answer({ detail: [{ msg: 'field required' }] }, 422);
      assert.deepEqual(await printPicture({ ...job, daemonUrl: url }), failed);
      reply = { status: 500, body: 'Internal Server Error' };
      assert.deepEqual(await printPicture({ ...job, daemonUrl: url }), failed);
      reply = { status: 200, body: '', hang: true };
      assert.deepEqual(await printPicture({ ...job, daemonUrl: url }, 150), failed);
      assert.deepEqual(await printPicture({ ...job, daemonUrl: DEAD }), failed);
    });

    it('fails when the strip cannot be fetched', async () => {
      assert.deepEqual(await printPicture({ ...job, daemonUrl: url, image: `${DEAD}/strip.jpg` }), { ok: false, reason: 'image' });
      assert.equal(seen.length, 0);
    });
  });

  it('prints a test sheet on the chosen printer', async () => {
    answer({ status: 'sent', job_id: '1' });
    assert.equal((await printTestSheet(url, 'DNP')).ok, true);
    assert.deepEqual(seen, [{ path: '/printer/test', body: { printer: 'DNP' } }]);
  });

  describe('fetchPrinterStatus', () => {
    it('reads the chosen printer and the list', async () => {
      const body = {
        name: 'DNP_DS_RX1',
        label: 'DNP DS-RX1',
        state: 'paper',
        printers: [{ name: 'DNP_DS_RX1', label: 'DNP DS-RX1', state: 'paper' }],
      };
      answer(body);
      assert.deepEqual(await fetchPrinterStatus(url, 'A & B'), body);
      assert.equal(seen[0].path, '/printer/status?printer=A%20%26%20B');
    });

    it('is missing when the daemon is off or older', async () => {
      const none = { name: null, label: null, state: 'missing', printers: [] };
      assert.deepEqual(await fetchPrinterStatus(DEAD), none);
      answer({ printer_name: 'DNP DS-RX1HS', is_online: true, ribbon_remaining_count: 558 });
      assert.deepEqual(await fetchPrinterStatus(url), none);
    });
  });

  describe('triggerHardwareDslrCapture', () => {
    it('returns the photo', async () => {
      answer({ status: 'success', base64: STRIP, image_path: '/tmp/a.jpg' });
      const res = await triggerHardwareDslrCapture(2000, url);
      assert.deepEqual([res.success, res.base64, res.imagePath], [true, STRIP, '/tmp/a.jpg']);
    });

    it('reports a failed shot without throwing', async () => {
      answer({ detail: 'busy' }, 503);
      assert.match((await triggerHardwareDslrCapture(2000, url)).error || '', /HTTP 503/);
      assert.match((await triggerHardwareDslrCapture(2000, DEAD)).error || '', /DSLR Capture Error/);
      reply = { status: 200, body: '', hang: true };
      assert.equal((await triggerHardwareDslrCapture(100, url)).success, false);
    });
  });

  it('takes the daemon address from the environment', () => {
    const { HARDWARE_DAEMON_URL: a, NEXT_PUBLIC_HARDWARE_DAEMON_URL: b } = process.env;
    delete process.env.HARDWARE_DAEMON_URL;
    delete process.env.NEXT_PUBLIC_HARDWARE_DAEMON_URL;
    assert.equal(getHardwareDaemonUrl(), 'http://127.0.0.1:8000');
    process.env.NEXT_PUBLIC_HARDWARE_DAEMON_URL = 'http://127.0.0.1:9000';
    assert.equal(getHardwareDaemonUrl(), 'http://127.0.0.1:9000');
    if (a === undefined) delete process.env.HARDWARE_DAEMON_URL; else process.env.HARDWARE_DAEMON_URL = a;
    if (b === undefined) delete process.env.NEXT_PUBLIC_HARDWARE_DAEMON_URL; else process.env.NEXT_PUBLIC_HARDWARE_DAEMON_URL = b;
  });
});
