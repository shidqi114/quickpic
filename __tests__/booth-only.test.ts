// Only paired photoboxes get the booth's code (docs/adr/0002). One import of it by a page that everybody can
// open would hand it out again, and nothing on the screen would show that. So this follows the imports.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** The guest's way through a session, the features others don't have, the repairs, and the camera and printer. */
const BOOTH_ONLY = [
  'app/(app)/booth/[key]/Photobooth.tsx',
  'components/ux/CameraSessionPanel.tsx',
  'components/ux/CollectPrint.tsx',
  'components/ux/OldPhotoStep.tsx',
  'components/ux/PhotoPickSlots.tsx',
  'components/ux/SplitFrameEditor.tsx',
  'components/ux/StaffTroubleshoot.tsx',
  'lib/booth/bestShot.ts',
  'lib/booth/capture.ts',
  'lib/booth/fixes.ts',
  'lib/booth/flow.ts',
  'lib/booth/genuine.ts',
  'lib/booth/pickupRepo.ts',
  'lib/booth/purchase.ts',
  'lib/booth/thenNow.ts',
  'lib/booth/troubleshoot.ts',
  'lib/booth/useHelp.ts',
  'lib/booth/useSelfRepair.ts',
  'lib/booth/useSharpest.ts',
  'lib/booth/useSpeed.ts',
  'lib/booth/useUploads.ts',
  'lib/hardware/daemon-client.ts',
];

const SRC = join(import.meta.dirname, '../src');
const KIOSK = 'app/(app)/booth/[key]/';

/** The files that a file uses, apart from their types: those are gone in the browser. */
function importsOf(file: string): string[] {
  const code = readFileSync(join(SRC, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
  const named = [...code.matchAll(/(?:^|\n)\s*(?:import|export)\s+(?!type\s)([^'";]*?)\s*from\s*['"]([^'"]+)['"]/g)]
    .filter(([, names]) => !/^\{(\s*type\s[^,}]*,?)*\s*\}$/.test(names))
    .map((m) => m[2]);
  const others = [...code.matchAll(/(?:^|\n)\s*import\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)|new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta/g)].map((m) => m[1] ?? m[2] ?? m[3]);
  return [...named, ...others].flatMap((name) => {
    const path = name.startsWith('@/') ? name.slice(2) : name.startsWith('.') ? join(dirname(file), name) : null;
    if (path === null) return [];
    const found = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((end) => path + end).find((p) => /\.\w+$/.test(p) && existsSync(join(SRC, p)));
    assert.ok(found, `${file} uses ${name}, which this test can't find`);
    return /\.tsx?$/.test(found) ? [found] : [];
  });
}

/** Every file used from these ones, with the way there. */
function reach(starts: string[]) {
  const way = new Map(starts.map((s) => [s, s]));
  for (const file of way.keys()) for (const next of importsOf(file)) if (!way.has(next)) way.set(next, `${way.get(file)} → ${next}`);
  return way;
}

const pages = readdirSync(join(SRC, 'app'), { recursive: true, encoding: 'utf8' })
  .map((f) => join('app', f).replaceAll('\\', '/'))
  // Routes and pictures stay on the server.
  .filter((f) => /\.tsx?$/.test(f) && !/\/(route|robots|sitemap|manifest|opengraph-image|twitter-image)\.tsx?$/.test(f));

test('no page that everybody can open uses the code of the booth', () => {
  const open = reach(pages.filter((f) => !f.startsWith(KIOSK)));
  assert.ok(open.size > 100, 'the pages were followed');
  for (const file of BOOTH_ONLY) assert.ok(!open.has(file), `Strangers would get ${file}: ${open.get(file)}`);
});

test('the booth itself uses all of it', () => {
  const booth = reach(pages.filter((f) => f.startsWith(KIOSK)));
  for (const file of BOOTH_ONLY) assert.ok(booth.has(file), file);
});
