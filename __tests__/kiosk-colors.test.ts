import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrast } from '../src/lib/color.ts';
import { kioskColors } from '../src/lib/booth/kioskColors.ts';

const own = { accentColor: '', backdropColor: '', inkColor: '' };

test('QuickPic blue, black and white unless the Owner chose colours', () => {
  const c = kioskColors(own);
  assert.deepEqual([c['--pop'], c['--pop-ink'], c['--pop-button'], c['--color-stage']], ['#1a4be0', '#ffffff', '#ffffff', '#111111']);
});

test('an Owner backdrop is used on every screen, with the accent on its buttons', () => {
  const c = kioskColors({ ...own, accentColor: '#ff5a1f', backdropColor: '#fff4e0' });
  assert.deepEqual([c['--pop'], c['--color-stage'], c['--pop-button']], ['#fff4e0', '#fff4e0', '#ff5a1f']);
  assert.equal(c['--color-stage-ink'], '#111111');
});

test('text and buttons stay readable on any accent and backdrop', () => {
  for (const accentColor of ['', '#ffee00', '#000000', '#ffffff', '#e0218a', '#00c853', '#808080']) {
    for (const backdropColor of ['', '#fff4e0', '#2b0a3d', '#777777']) {
      const c = kioskColors({ ...own, accentColor, backdropColor });
      for (const on of ['color-accent', 'color-stage', 'pop', 'pop-button'] as const) {
        assert.ok(contrast(c[`--${on}`], c[`--${on}-ink`]) >= 3, `${on} with ${accentColor || 'blue'} on ${backdropColor || 'black'}`);
      }
      for (const [button, behind] of [['--color-accent', '--color-stage'], ['--pop-button', '--pop']] as const) {
        assert.ok(contrast(c[button], c[behind]) >= 1.5, `${button} vanishes with ${accentColor || 'blue'} on ${backdropColor || 'black'}`);
      }
    }
  }
});
