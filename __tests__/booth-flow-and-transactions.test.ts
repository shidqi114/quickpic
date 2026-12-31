import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstStep, flowOrder, shotsAllowed, stepAfter, stepBefore } from '../src/lib/booth/flow.ts';
import { boothPackages, sessionsIn } from '../src/lib/booth/pricing.ts';
import { cleanWhatsapp, correctPrice, makeLatePrice, makeReprint, makeTransaction, newTransactionId, validateCustomer } from '../src/lib/booth/transaction.ts';
import { DEFAULT_BOOTH_CONFIG, MAX_PRICE, stampFields, toConfig } from '../src/lib/booth/settings.ts';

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
  assert.equal(shotsAllowed({ flow: 'unlimited', shotCount: 4, unlimitedMax: 20, thenNow: true }), 20);
  assert.equal(shotsAllowed({ flow: 'photo_first', shotCount: 4, unlimitedMax: 20, thenNow: true }), 4);
  // An old photo is stored with the others, and a session has 50 places.
  assert.equal(shotsAllowed({ flow: 'unlimited', shotCount: 4, unlimitedMax: 50, thenNow: true }), 49);
  assert.equal(shotsAllowed({ flow: 'unlimited', shotCount: 4, unlimitedMax: 50, thenNow: false }), 50);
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
  const c = toConfig(stampFields({ flow: 'frame_first', accentColor: '#ff0000', inkColor: 'red', categoryPrices: { Wedding: 50000.4, Bad: Number.NaN, Huge: 1e15 } }));
  assert.equal(c.flow, 'frame_first');
  assert.equal(c.accentColor, '#ff0000');
  assert.equal(c.inkColor, '');
  assert.deepEqual(c.categoryPrices, { Wedding: 50000, Huge: MAX_PRICE });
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
  const sale = { sessionId: 's1', prints: 2, amount: 20000, at: 1000 };
  const reprint = makeReprint(pairing, sale);
  assert.deepEqual([reprint.method, reprint.amount, reprint.extraAmount, reprint.sessions, reprint.prints, reprint.extraPrints], ['qris', 20000, 20000, 0, 2, 2]);
  assert.equal(newTransactionId(session), 'tx_s1');
  assert.equal(newTransactionId(reprint), 'tx_s1_rs');
  assert.notEqual(newTransactionId(makeReprint(pairing, { ...sale, at: 1001 })), newTransactionId(reprint));
  const cash = makeReprint(pairing, sale, { staffId: 'rina' });
  assert.deepEqual([cash.method, cash.staffId, cash.amount], ['cash', 'rina', 20000]);
});

test('cash names the User who took it, and its session has no discount', () => {
  const pairing = { boothId: 'b1', ownerId: 'o1', outletId: 'x1' };
  const cash = makeTransaction({ pairing, sessionId: 's1', mode: 'regular', payment: { method: 'cash', status: 'settled', amount: 50000 }, gross: 50000, staffId: 'rina' });
  assert.deepEqual([cash.method, cash.amount, cash.discount, cash.staffId], ['cash', 50000, 0, 'rina']);
});

test('a price typed later is a session of its own record, one per session', () => {
  const pairing = { boothId: 'b1', ownerId: 'o1', outletId: 'x1' };
  const late = makeLatePrice(pairing, { sessionId: 's1', prints: 2, amount: 50000, at: 1000 }, { staffId: 'rina' });
  assert.deepEqual([late.method, late.amount, late.sessions, late.prints, late.extraAmount, late.staffId, late.late], ['cash', 50000, 1, 2, 0, 'rina', true]);
  assert.equal(newTransactionId(late), 'tx_s1_price');
  // The cloud refuses fields that are undefined.
  assert.equal('staffId' in makeLatePrice(pairing, { sessionId: 's1', prints: 2, amount: 50000 }, {}), false);
});

test('a corrected price keeps what was typed first', () => {
  const pairing = { boothId: 'b1', ownerId: 'o1', outletId: 'x1' };
  const sale = { sessionId: 's1', prints: 2, amount: 350000, at: 1000 };
  const late = makeLatePrice(pairing, sale, { staffId: 'rina' });
  const once = { ...late, ...correctPrice(late, 35000, 'ana@x.test', 2000) };
  assert.deepEqual([once.amount, once.extraAmount, once.corrected], [35000, 0, { from: 350000, by: 'ana@x.test', at: 2000 }]);
  const twice = { ...once, ...correctPrice(once, 40000, 'budi@x.test', 3000) };
  assert.deepEqual([twice.amount, twice.corrected], [40000, { from: 350000, by: 'budi@x.test', at: 3000 }]);
  assert.equal(correctPrice(makeReprint(pairing, sale, {}), 20000, 'ana@x.test').extraAmount, 20000);
});
