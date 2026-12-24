import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boothPackages } from '../src/lib/booth/pricing.ts';
import { freeSession, paidSession, printsNow } from '../src/lib/booth/purchase.ts';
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

test('with printing off, nothing is sold or printed as a print', () => {
  const off = { ...config, printEnabled: false };
  assert.equal(printsNow(freeSession(off)), 0);
  assert.deepEqual(boothPackages(off).map((p) => p.physicalPrintsCount), [0, 0]);
});
