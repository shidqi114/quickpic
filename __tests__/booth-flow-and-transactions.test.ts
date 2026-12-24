import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstStep, flowOrder, shotsAllowed, stepAfter, stepBefore } from '../src/lib/booth/flow.ts';
import { boothPackages, sessionsIn } from '../src/lib/booth/pricing.ts';
import { cleanWhatsapp, makeReprint, makeTransaction, newTransactionId, validateCustomer } from '../src/lib/booth/transaction.ts';
import { DEFAULT_BOOTH_CONFIG, setField, toConfig } from '../src/lib/booth/settings.ts';

test('photo first shoots, then picks a frame; frame first picks, then shoots', () => {
  assert.deepEqual(flowOrder('photo_first'), ['CAMERA_SESSION', 'FRAME_PICK', 'PHOTO_PICK_SLOTS']);
  assert.equal(firstStep('frame_first'), 'FRAME_PICK');
  assert.equal(stepAfter('frame_first', 'FRAME_PICK'), 'CAMERA_SESSION');
  assert.equal(stepAfter('photo_first', 'CAMERA_SESSION'), 'FRAME_PICK');
  assert.equal(stepAfter('photo_first', 'PHOTO_PICK_SLOTS'), 'SPLIT_FRAME_EDITOR');
  assert.equal(stepBefore('frame_first', 'FRAME_PICK'), 'WELCOME');
  assert.equal(stepBefore('frame_first', 'PHOTO_PICK_SLOTS'), 'CAMERA_SESSION');
});

test('unlimited flow takes up to the cap', () => {
  assert.equal(shotsAllowed({ flow: 'unlimited', shotCount: 4, unlimitedMax: 20 }), 20);
  assert.equal(shotsAllowed({ flow: 'photo_first', shotCount: 4, unlimitedMax: 20 }), 4);
});

test('bundle pricing offers 1, 2 and 3 sessions; zero hides an option', () => {
  const base = { ...DEFAULT_BOOTH_CONFIG, price: 35000 };
  assert.deepEqual(boothPackages(base).map((p) => p.id), ['session']);
  const pk = boothPackages({ ...base, bundle2Price: 60000, bundle3Price: 85000 });
  assert.deepEqual(pk.map((p) => [p.id, p.price, sessionsIn(p)]), [['session', 35000, 1], ['sessions-2', 60000, 2], ['sessions-3', 85000, 3]]);
});

test('category pricing offers one package per priced category', () => {
  const c = { ...DEFAULT_BOOTH_CONFIG, pricingModel: 'category' as const, categoryPrices: { Wedding: 50000, Birthday: 0, Kids: 30000 } };
  const pk = boothPackages(c);
  assert.deepEqual(pk.map((p) => [p.category, p.price]), [['Wedding', 50000], ['Kids', 30000]]);
  assert.equal(boothPackages({ ...c, categoryPrices: {} })[0].id, 'session');
});

test('new settings fields round-trip and bad values fall back', () => {
  let f = setField({}, 'flow', 'frame_first');
  f = setField(f, 'accentColor', '#ff0000');
  f = setField(f, 'inkColor', 'red');
  f = setField(f, 'categoryPrices', { Wedding: 50000.4, Bad: Number.NaN } as never);
  f = setField(f, 'orientation', 'sideways' as never);
  const c = toConfig(f);
  assert.equal(c.flow, 'frame_first');
  assert.equal(c.accentColor, '#ff0000');
  assert.equal(c.inkColor, '');
  assert.deepEqual(c.categoryPrices, { Wedding: 50000 });
  assert.equal(c.orientation, 'landscape');
  assert.equal(toConfig({}).flow, 'photo_first');
});

test('WhatsApp numbers are cleaned; name is optional', () => {
  assert.equal(cleanWhatsapp(' 0812-3456 7890 '), '081234567890');
  assert.equal(cleanWhatsapp('+62 812 3456 7890'), '+6281234567890');
  assert.equal(cleanWhatsapp('12345'), null);
  assert.equal(cleanWhatsapp('abc'), null);
  assert.deepEqual(validateCustomer('  ', '0812345678'), { ok: true, customer: { whatsapp: '0812345678' } });
  assert.deepEqual(validateCustomer('Sari', '0812345678'), { ok: true, customer: { name: 'Sari', whatsapp: '0812345678' } });
  assert.deepEqual(validateCustomer('Sari', ''), { ok: false, error: 'whatsapp' });
});

test('transactions record method, discount, prints and staff', () => {
  const pairing = { boothId: 'b1', ownerId: 'o1', outletId: 'x1' };
  const paid = makeTransaction({ pairing, sessionId: 's1', at: 5, mode: 'regular', payment: { status: 'settled', amount: 30000, voucherApplied: { code: 'HALF' } }, gross: 35000, pkg: { id: 'session', physicalPrintsCount: 1 }, extraPrints: 2, frame: { id: 'f', name: 'Strip' }, customer: { whatsapp: '0812345678' } });
  assert.equal(paid.method, 'voucher');
  assert.equal(paid.discount, 5000);
  assert.equal(paid.prints, 3);
  assert.equal(paid.extraPrints, 2);
  assert.equal(paid.voucherCode, 'HALF');
  const skipped = makeTransaction({ pairing, sessionId: 's2', mode: 'regular', payment: { status: 'bypassed', amount: 0 }, gross: 35000, staffId: 'rina' });
  assert.equal(skipped.method, 'bypass');
  assert.equal(skipped.staffId, 'rina');
  const free = makeTransaction({ pairing, sessionId: 's3', mode: 'event', payment: { status: 'settled', amount: 99 }, staffId: 'rina' });
  assert.deepEqual([free.method, free.amount, free.discount, free.staffId], ['event', 0, 0, undefined]);
});

test('a paid reprint is money and prints without a new session, and a record of its own', () => {
  const pairing = { boothId: 'b1', ownerId: 'o1', outletId: 'x1' };
  const session = makeTransaction({ pairing, sessionId: 's1', at: 5, mode: 'regular', payment: { status: 'settled', amount: 35000 }, pkg: { id: 'session', physicalPrintsCount: 1 } });
  const reprint = makeReprint(pairing, 's1', 2, 10000, 1000);
  assert.deepEqual([reprint.method, reprint.amount, reprint.extraAmount, reprint.sessions, reprint.prints], ['qris', 10000, 10000, 0, 2]);
  assert.equal(newTransactionId(session), 'tx_s1');
  assert.equal(newTransactionId(reprint), 'tx_s1_rs');
  assert.notEqual(newTransactionId(makeReprint(pairing, 's1', 2, 10000, 1001)), newTransactionId(reprint));
});
