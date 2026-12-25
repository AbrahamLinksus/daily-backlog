/**
 * @jest-environment node
 */
// The real launcher and notification icon files (T-86).
import { describe, expect, it } from '@jest/globals';
import { getConfig } from 'expo/config';
import { join } from 'node:path';

import { readPng, type Pixels } from '../native/png';
import { attributes, read } from '../native/resourceFiles';

const ROOT = join(__dirname, '../..');
const SIZE = 1024;
// The 66 dp circle of the 108 dp canvas, plus one pixel for smoothed edges.
const SAFE_RADIUS = (SIZE * 33) / 108 + 1;

const layer = (name: string): Pixels => readPng(join(ROOT, `assets/icon/${name}.png`));

/** Every pixel as [x, y, red, green, blue, alpha] handed to a test, which counts the ones it keeps. */
function count({ width, rgba }: Pixels, keep: (pixel: number[]) => boolean): number {
  let found = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const at = i / 4;
    const pixel = [at % width, Math.floor(at / width), ...rgba.subarray(i, i + 4)];
    if (keep(pixel)) found += 1;
  }
  return found;
}

const fromCentre = (x: number, y: number) => Math.hypot(x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2);

describe('launcher icon', () => {
  it('the resolved config names the three files of this app', () => {
    const { exp } = getConfig(ROOT, { skipSDKVersionRequirement: true });

    expect(exp.android?.package).toBe('app.dailybacklog');
    expect(exp.android?.adaptiveIcon).toEqual({
      foregroundImage: './assets/icon/foreground.png',
      backgroundImage: './assets/icon/background.png',
      monochromeImage: './assets/icon/monochrome.png',
    });
  });
});

describe('launcher icon pictures', () => {
  it.each(['foreground', 'background', 'monochrome'])('%s is 1024 px square', (name) => {
    const { width, height } = layer(name);

    expect([width, height]).toEqual([SIZE, SIZE]);
  });

  it('background is the opaque #1F1F1F everywhere', () => {
    const gray = [0x1f, 0x1f, 0x1f, 255].join();

    expect(count(layer('background'), (p) => p.slice(2).join() !== gray)).toBe(0);
  });

  it.each(['foreground', 'monochrome'])('%s is drawn on a transparent ground', (name) => {
    const picture = layer(name);

    expect(picture.rgba[3]).toBe(0);
    expect(count(picture, ([, , , , , alpha]) => alpha === 255)).toBeGreaterThan(0);
  });

  it.each(['foreground', 'monochrome'])('%s stays inside the 66 dp safe circle', (name) => {
    const outside = count(
      layer(name),
      ([x = 0, y = 0, , , , alpha = 0]) => alpha > 0 && fromCentre(x, y) > SAFE_RADIUS,
    );

    expect(outside).toBe(0);
  });

  it('monochrome has one colour', () => {
    const other = count(layer('monochrome'), ([, , r, g, b, alpha = 0]) => {
      return alpha > 0 && (r !== 255 || g !== 255 || b !== 255);
    });

    expect(other).toBe(0);
  });
});

describe('notification icon', () => {
  const xml = read('res/drawable/ic_notification.xml');

  it('is a 24 dp vector filled only with white', () => {
    expect(attributes(xml.slice(0, xml.indexOf('<path')))).toMatchObject({
      width: '24dp',
      height: '24dp',
      viewportWidth: '24',
      viewportHeight: '24',
    });
    expect(new Set(xml.match(/#[0-9A-Fa-f]{6,8}/g))).toEqual(new Set(['#FFFFFFFF']));
  });

  it('is the icon the reminders use', () => {
    const notifier = read('java/app/dailybacklog/nativekit/notify/ReminderNotifier.kt');

    expect(notifier).toContain('setSmallIcon(R.drawable.ic_notification)');
  });
});
