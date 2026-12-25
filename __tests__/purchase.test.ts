import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boothPackages } from '../src/lib/booth/pricing.ts';
import { freeSession, nextSession, paidSession, printsNow, typedSession } from '../src/lib/booth/purchase.ts';
import { DEFAULT_BOOTH_CONFIG } from '../src/lib/booth/settings.ts';
import type { PaymentDetails } from '../src/types/photobooth.ts';

const config = { ...DEFAULT_BOOTH_CONFIG, price: 35000, bundle2Price: 60000, printEnabled: true, printCopies: 2 };
const two = boothPackages(config)[1];
const payment: PaymentDetails = { method: 'qris_midtrans', amount: 70000, transactionId: 'T1', status: 'settled' };

test('a free session has no payment, no extra prints and is not recorded yet', () => {
  const free = freeSession({ ...config, pricingModel: 'category', categoryPrices: { strip: 30000 } });
  assert.deepEqual([free.payment, free.extraPrints, free.gross, free.sessionsLeft, free.recorded], [null, 0, 0, 0, false]);
  assert.equal(free.pkg.category, undefined);
  assert.equal(printsNow(free), 2);
});

test('a bundle keeps count of its sessions, and prints the extra prints once', () => {
  const bought = paidSession(two, payment, 1, 10000);
  assert.deepEqual([bought.gross, bought.sessionsLeft], [70000, 1]);
  assert.equal(printsNow(bought), 3);
  assert.equal(printsNow({ ...bought, recorded: true }), 2);
});

test('every session has an id of its own from the start, so a sale can be saved the moment it is paid', () => {
  const bought = paidSession(two, payment, 1, 10000);
  assert.match(bought.sessionId, /^session_[0-9a-f]{32}$/);
  const second = nextSession({ ...bought, recorded: true });
  assert.notEqual(second.sessionId, bought.sessionId);
  assert.deepEqual([second.sessionsLeft, second.recorded, printsNow(second)], [0, true, 2]);
});

test('a price typed by a User is one session of any frame, paid in cash or skipped', () => {
  const cash = typedSession({ ...config, pricingModel: 'category', categoryPrices: { strip: 30000 } }, 50000, true, 'rina');
  assert.deepEqual([cash.payment?.method, cash.payment?.status, cash.payment?.amount, cash.gross, cash.staffId], ['cash', 'settled', 50000, 50000, 'rina']);
  assert.deepEqual([cash.pkg.price, cash.pkg.category, cash.sessionsLeft, printsNow(cash)], [50000, undefined, 0, 2]);
  const skipped = typedSession(config, 0, false);
  assert.deepEqual([skipped.payment?.method, skipped.payment?.status, skipped.gross, skipped.staffId], ['cash_bypass', 'bypassed', 0, undefined]);
});

test('with printing off, nothing is sold or printed as a print', () => {
  const off = { ...config, printEnabled: false };
  assert.equal(printsNow(freeSession(off)), 0);
  assert.deepEqual(boothPackages(off).map((p) => p.physicalPrintsCount), [0, 0]);
});
