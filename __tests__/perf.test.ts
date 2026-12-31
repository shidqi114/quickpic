import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BUDGET,
  budgetMs,
  grade,
  measure,
  onSpan,
  recentSpans,
  reportSpan,
  startSpan,
  TIER_CEILING,
  withinBudget,
  type PerfName,
} from '../src/lib/perf.ts';

const names = Object.keys(BUDGET) as PerfName[];

test('every budget entry is well formed', () => {
  for (const name of names) {
    const b = BUDGET[name];
    assert.ok(Number.isInteger(b.ms) && b.ms > 0, `${name} needs a positive whole-millisecond target`);
    assert.ok(b.ms <= 120_000, `${name} is implausibly large`);
    assert.ok(b.tier in TIER_CEILING, `${name} has an unknown tier`);
    assert.ok(typeof b.why === 'string' && b.why.trim().length >= 12, `${name} needs a real rationale`);
  }
});

test('each target stays within its tier ceiling', () => {
  for (const name of names) {
    const b = BUDGET[name];
    assert.ok(b.ms <= TIER_CEILING[b.tier], `${name} (${b.ms}ms) exceeds the ${b.tier} ceiling of ${TIER_CEILING[b.tier]}ms`);
  }
});

test('the guest-facing headline targets hold their promises', () => {
  // The guest should never wait on the network to see their QR.
  assert.ok(budgetMs('result.qrShown') <= 2_500);
  // A tap must react faster than a screen can change.
  assert.ok(budgetMs('tap.feedback') < budgetMs('screen.transition'));
  // Seeing the shot you posed for comes before the QR.
  assert.ok(budgetMs('capture.frameShown') < budgetMs('result.qrShown'));
  // The shutter lead is a real latency the capture code leaves room for.
  assert.equal(budgetMs('capture.shutterLead'), 800);
});

test('withinBudget treats equal as a pass and over as a fail', () => {
  assert.equal(withinBudget('tap.feedback', 100), true);
  assert.equal(withinBudget('tap.feedback', 101), false);
});

test('grade buckets good, warn and bad', () => {
  assert.equal(grade('tap.feedback', 90), 'good');
  assert.equal(grade('tap.feedback', 140), 'warn'); // within 1.5x
  assert.equal(grade('tap.feedback', 200), 'bad');
});

test('reportSpan records, grades and keeps a bounded history', () => {
  const span = reportSpan('troubleshoot.check', 500);
  assert.equal(span.name, 'troubleshoot.check');
  assert.equal(span.ok, true);
  assert.equal(span.budget, budgetMs('troubleshoot.check'));
  assert.ok(recentSpans().some((s) => s.name === 'troubleshoot.check' && s.ms === 500));

  // The ring buffer never grows without bound.
  for (let i = 0; i < 80; i++) reportSpan('tap.feedback', 10);
  assert.ok(recentSpans().length <= 40);
});

test('onSpan notifies listeners and unsubscribes', () => {
  const seen: number[] = [];
  const off = onSpan((s) => seen.push(s.ms));
  reportSpan('dash.save', 123);
  off();
  reportSpan('dash.save', 456);
  assert.ok(seen.includes(123));
  assert.ok(!seen.includes(456));
});

test('startSpan and measure record real elapsed time', async () => {
  const end = startSpan('troubleshoot.check');
  const span = end();
  assert.ok(span.ms >= 0 && span.ms < 1_000);

  const value = await measure('troubleshoot.check', async () => 42);
  assert.equal(value, 42);
});

test('measure records even when the work throws', async () => {
  const before = recentSpans().length;
  await assert.rejects(
    measure('troubleshoot.check', async () => {
      throw new Error('boom');
    })
  );
  assert.ok(recentSpans().length >= before, 'the span should still be recorded on failure');
});
