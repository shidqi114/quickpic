import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageRules } from '../src/lib/server/pageRules.ts';

const allowed = (kind: string) => pageRules(false).split('; ').find((r) => r.startsWith(kind))!;

test('a booth may load data and the Canon live view from the hardware daemon', () => {
  for (const kind of ['connect-src', 'img-src']) {
    assert.match(allowed(kind), /http:\/\/localhost:8000/, kind);
    assert.match(allowed(kind), /http:\/\/127\.0\.0\.1:8000/, kind);
  }
});

test('live pages run no eval and are framed nowhere else', () => {
  assert.doesNotMatch(allowed('script-src'), /unsafe-eval/);
  assert.equal(allowed('frame-ancestors'), "frame-ancestors 'self'");
});
