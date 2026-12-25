import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canInstallUpdate } from '../src/lib/booth/electron.ts';

test('an update installs only on the welcome screen with staff screens closed', () => {
  const ready = { status: 'ready' as const, version: '0.1.9' };
  assert.equal(canInstallUpdate(ready, 'WELCOME', false), true);
  assert.equal(canInstallUpdate(ready, 'CAMERA_SESSION', false), false);
  assert.equal(canInstallUpdate(ready, 'RESULT_QR', false), false);
  assert.equal(canInstallUpdate(ready, 'WELCOME', true), false);
  assert.equal(canInstallUpdate({ status: 'downloading', progress: 40 }, 'WELCOME', false), false);
  assert.equal(canInstallUpdate(null, 'WELCOME', false), false);
});

test('builds publish to GitHub with file names the update feed can find', () => {
  const build = JSON.parse(readFileSync('package.json', 'utf8')).build;
  assert.equal(build.publish[0].provider, 'github');
  for (const name of [build.mac.artifactName, build.nsis.artifactName, build.portable.artifactName]) {
    // GitHub turns spaces in asset names into dots, which latest.yml would not match.
    assert.ok(name && !name.includes(' '), name);
  }
  assert.ok(build.mac.target.includes('zip'), 'macOS updates install from the zip');
});

test('the release workflow uploads the update feeds', () => {
  const wf = readFileSync('.github/workflows/build-executables.yml', 'utf8');
  for (const file of ['dist/latest.yml', 'dist/latest-mac.yml', 'dist/*.zip', 'dist/*.blockmap']) assert.ok(wf.includes(file), file);
});

test('nothing is released unless both the Windows and the Mac build succeed', () => {
  const wf = readFileSync('.github/workflows/build-executables.yml', 'utf8');
  assert.match(wf, /publish-release:[\s\S]*?needs: \[build-windows, build-mac\]\n\s+runs-on/);
  assert.doesNotMatch(wf, /continue-on-error|if: always\(\)|if-no-files-found: warn/);
});
