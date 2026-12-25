import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { toBioPage } from '../src/lib/bio.ts';
import { toBypass } from '../src/lib/booth/bypass.ts';
import { toHealth } from '../src/lib/booth/health.ts';
import { toBooth } from '../src/lib/booth/pairing.ts';
import { hasPhotos } from '../src/lib/booth/sessionAssets.ts';
import { toConfig } from '../src/lib/booth/settings.ts';
import { toTemplate } from '../src/lib/booth/templates.ts';
import { toTransaction } from '../src/lib/booth/transaction.ts';
import { countIn, listIn, mapIn, numberIn, textIn, textsIn, timeIn, type RawDoc } from '../src/lib/clean.ts';
import { toSession } from '../src/lib/sessionRecord.ts';

/** One of everything a record can hold in place of what belongs there. */
const ODD: unknown[] = [undefined, null, 0, -1, 1.5, NaN, Infinity, 1e300, '', 'text', true, [], [null], ['a', 7], {}, { a: null }, { toString: null }];

describe('records that something else wrote', () => {
  it('counts a value of the wrong kind as missing', () => {
    for (const v of ODD) {
      assert.equal(typeof textIn(v), 'string');
      assert.ok(Number.isFinite(numberIn(v)) && countIn(v) >= 0);
      assert.ok(!Number.isNaN(new Date(timeIn(v)).getTime()), String(numberIn(v)));
      assert.ok(Array.isArray(listIn(v, textIn)) && textsIn(v).every((s) => s && typeof s === 'string'));
      assert.equal(Array.isArray(mapIn(v)), false);
    }
    assert.deepEqual([countIn(-5), countIn('5'), timeIn(8.64e15), timeIn(8.65e15)], [0, 0, 8.64e15, 0]);
  });

  it('gives a page something it can show, whatever is in a field', () => {
    const readers: Record<string, [keys: string[], read: (raw: RawDoc) => object | null | undefined]> = {
      photobox: [['ownerId', 'outletId', 'name', 'location', 'createdAt', 'fields', 'pairedAt', 'unpairedAt', 'lastSeenAt', 'camera', 'health'], toBooth],
      sale: [['boothId', 'at', 'method', 'amount', 'discount', 'sessions', 'prints', 'extraPrints', 'extraAmount', 'customer', 'corrected', 'location', 'frameName', 'consent'], toTransaction],
      bypass: [['boothId', 'kind', 'amount', 'at', 'by', 'sessionId'], toBypass],
      template: [['name', 'title', 'operatingMode', 'frameIds', 'filterIds', 'createdAt', 'logoUrl'], (raw) => toTemplate(raw, 'main')],
      session: [['ownerId', 'boothName', 'eventId', 'createdAt', 'expiresAt', 'prints', 'compositeUrl', 'rawPhotos', 'livePhotos', 'assets', 'consent', 'uploading', 'deletedAt'], toSession],
      health: [['printer', 'uploads', 'at'], toHealth],
      'link page': [['title', 'links', 'slug'], (raw) => toBioPage({ ownerId: 'o', ...raw }, raw.id)],
    };
    const shown = (v: unknown, name: string): void => {
      if (typeof v === 'number') assert.ok(Number.isFinite(v), name);
      if (Array.isArray(v)) v.forEach((x) => shown(x, name));
      else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => shown(x, `${name}.${k}`));
    };
    for (const [name, [keys, read]] of Object.entries(readers)) {
      const plain = read({ id: 'good-id' });
      for (const key of keys) {
        for (const v of ODD) {
          const got = read({ id: 'good-id', [key]: v });
          shown(got, `${name}.${key}`);
          for (const [k, x] of Object.entries(plain ?? {})) assert.equal(typeof (got as Record<string, unknown>)?.[k] === typeof x || (name === 'session' && key === 'deletedAt'), true, `${name}.${k} with ${key} = ${String(JSON.stringify(v))}`);
        }
      }
    }
  });

  it('keeps every setting of a photobox usable', () => {
    for (const v of ODD) {
      const booth = toBooth({ id: 'b', fields: { price: { v, at: 1 }, frameIds: { v, at: 1 }, screenLook: { v, at: 1 }, categoryPrices: { v, at: 1 }, eventTitle: { v, at: 1 }, language: { v, at: 1 } } });
      const c = toConfig(booth.fields);
      assert.ok(Number.isFinite(c.price) && c.price >= 0);
      assert.ok(Array.isArray(c.frameIds) && typeof c.eventTitle === 'string' && ['en', 'id'].includes(c.language));
      assert.ok(Object.values(c.categoryPrices).every(Number.isFinite));
    }
  });

  it('reads a sale as it was saved', () => {
    const sale = { id: 'tx_s', boothId: 'b', ownerId: 'o', outletId: 'main', sessionId: 's', at: 5, method: 'cash', amount: 50000, discount: 0, sessions: 0, prints: 2, extraPrints: 1, extraAmount: 10000, customer: { whatsapp: '62811', name: 'Sari' }, corrected: { from: 40000, by: 'rina', at: 6 } };
    assert.deepEqual(toTransaction(sale), sale);
  });

  it('shows only pictures from the picture storage', () => {
    const mine = 'https://res.cloudinary.com/c/image/upload/v1/quickpic/o/e/s/strip';
    const bad = ['javascript:alert(1)', 'data:text/html,x', 'https://evil.example/x.png', 'http://res.cloudinary.com/x', 7, { url: mine }];
    for (const url of bad) {
      const s = toSession({ id: 's', compositeUrl: url, rawPhotos: [mine, url], livePhotos: [{ photoIndex: 0, gifUrl: url, videoUrl: url }], assets: [{ kind: 'strip', url }, { kind: 'script', url: mine }] });
      assert.ok(hasPhotos(s));
      assert.deepEqual([s.compositeUrl, s.rawPhotos, s.livePhotos?.[0].gifUrl, s.livePhotos?.[0].videoUrl, s.assets?.map((a) => a.url)], ['', [mine, ''], '', '', ['']]);
    }
  });

  it('keeps only what a session counts for once its photos are deleted', () => {
    const s = toSession({ id: 's', ownerId: 'o', boothId: 'b', createdAt: 1, expiresAt: 2, prints: 3, deletedAt: 9, compositeUrl: 'https://res.cloudinary.com/c/x', boothName: 'Lobby' });
    assert.deepEqual(s, { id: 's', ownerId: 'o', boothId: 'b', createdAt: 1, expiresAt: 2, prints: 3, deletedAt: 9 });
  });
});
