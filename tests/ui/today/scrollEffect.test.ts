import { describe, expect, it } from '@jest/globals';

import { layoutFor } from '../../../src/ui/hooks/useLayout';
import { colors } from '../../../src/ui/theme/tokens';
import {
  bigOpacity,
  buildScene,
  cardMinHeight,
  characterStyle,
  glowSize,
  glowStyle,
  headerShift,
  heroBox,
  ovalRadii,
  place,
  progress,
  sideGap,
  smallOpacity,
  solidOpacity,
  tappable,
  type Measures,
} from '../../../src/ui/today/scrollEffect';

/** A wide, a square and a tall picture. */
const STAND_INS = {
  wide: { nw: 200, nh: 160 },
  square: { nw: 160, nh: 160 },
  tall: { nw: 120, nh: 200 },
};

/** At 1200 the panel's inner width is that of the 1.6 : 1 : 1 split: (1200 - 88) * 1.6 / 3.6 - 2. */
const WINDOWS = [
  { width: 320, height: 640, P: 320, V: 559, safeTop: 24, wide: false, gap: 20 },
  { width: 390, height: 844, P: 390, V: 763, safeTop: 24, wide: false, gap: 20 },
  { width: 600, height: 960, P: 600, V: 879, safeTop: 24, wide: false, gap: 50 },
  { width: 1200, height: 800, P: 492, V: 750, safeTop: 0, wide: true, gap: 44.28 },
];
const SHAPES = Object.entries(STAND_INS);
const CASES = WINDOWS.flatMap((window) =>
  SHAPES.map(([shape, art]) => ({ ...window, shape, art })),
);

const measures = (c: (typeof WINDOWS)[number]): Measures => ({
  P: c.P,
  V: c.V,
  helloH: c.safeTop + 16 + heroBox(c.P, c.height).height + 120,
  safeTop: c.safeTop,
  windowHeight: c.height,
  wide: c.wide,
});

describe.each(WINDOWS)('at $width wide', (c) => {
  it(`sideGap is ${c.gap}`, () => {
    expect(sideGap(c.P, c.wide)).toBeCloseTo(c.gap);
  });

  it('cardMinHeight leaves a slide as long as the header above the small header', () => {
    const { helloH, V, safeTop } = measures(c);

    const content = helloH + cardMinHeight(V, safeTop) + 16;

    expect(content - V).toBeCloseTo(helloH - 68 - safeTop);
  });
});

const setUp = (c: (typeof CASES)[number]) => {
  const m = measures(c);
  const scene = buildScene(m, c.art);
  const box = (k: number) => {
    const at = place(scene, k);
    const half = (scene.w * at.q) / 2;
    const top = at.feet - scene.h * at.q;
    return { left: at.cx - half, right: at.cx + half, top, bottom: at.feet };
  };
  return { m, scene, box, bar: 68 + c.safeTop };
};

describe.each(CASES)('the $shape picture at $width wide: its frames', (c) => {
  const { scene, box, bar } = setUp(c);
  it('starts fitted in the hero box, centred', () => {
    const hero = heroBox(c.P, c.height);

    expect(Math.max(scene.w / hero.width, scene.h / hero.height)).toBeCloseTo(1);
    expect(box(0).left + box(0).right).toBeCloseTo(c.P);
    expect(box(0).bottom).toBeCloseTo(c.safeTop + 16 + hero.height);
  });

  it('ends touching the right edge and the floor, within 54% and 300 by 360', () => {
    const end = box(1);

    expect(end.right).toBeCloseTo(c.P);
    expect(end.bottom).toBeCloseTo(c.V);
    expect(end.right - end.left).toBeLessThanOrEqual(Math.min(0.54 * c.P, 300) + 0.001);
    expect(end.bottom - end.top).toBeLessThanOrEqual(Math.min(0.54 * (c.V - bar), 360) + 0.001);
  });

  it('is whole on screen at every step of the slide', () => {
    for (let k = 0; k <= 1; k += 0.05) {
      const at = box(k);
      expect(at.left).toBeGreaterThanOrEqual(-0.001);
      expect(at.right).toBeLessThanOrEqual(c.P + 0.001);
      expect(at.top).toBeGreaterThanOrEqual(0);
      expect(at.bottom).toBeLessThanOrEqual(c.V + 0.001);
    }
  });
});

describe.each(CASES)('the $shape picture at $width wide: its oval', (c) => {
  const { m, scene } = setUp(c);

  it('keeps the oval centred on the character, in the card’s own space', () => {
    const size = glowSize(scene, c);
    const y = scene.travel / 2;

    const [x, down] = glowStyle(scene, y, size).transform;

    const at = place(scene, 0.5);
    expect((x?.translateX ?? 0) + size.width / 2 + sideGap(c.P, c.wide) + 1).toBeCloseTo(at.cx);
    expect((down?.translateY ?? 0) + size.height / 2 + m.helloH - y + 1).toBeCloseTo(at.cy);
  });

  it('has an oval of 0.74 w by 0.72 h in a view larger than the window', () => {
    const size = glowSize(scene, c);

    expect(ovalRadii(scene).rx).toBeCloseTo(0.74 * scene.w);
    expect(ovalRadii(scene).ry).toBeCloseTo(0.72 * scene.h);
    expect(size.width * Math.min(1, scene.s)).toBeCloseTo(3 * c.width);
    expect(size.height * Math.min(1, scene.s)).toBeCloseTo(3 * c.height);
  });
});

const scene = buildScene(measures(WINDOWS[1] as (typeof WINDOWS)[number]), STAND_INS.wide);
const { travel } = scene;

describe('the slide', () => {
  it('progress runs from 0 to 1 over the travel and stays there', () => {
    expect([-5, 0, travel / 2, travel, travel * 3].map((y) => progress(y, travel))).toEqual([
      0, 0, 0.5, 1, 1,
    ]);
    expect(progress(10, 0)).toBe(0);
  });

  it('scrolling back gives the same frames in reverse', () => {
    const ys = [0, travel / 4, travel / 2, travel];
    const down = ys.map((y) => characterStyle(scene, y, false));

    const up = [...ys].reverse().map((y) => characterStyle(scene, y, false));

    expect(up.reverse()).toEqual(down);
  });

  it('changes nothing but transform', () => {
    const size = { width: 100, height: 100 };

    expect(Object.keys(characterStyle(scene, travel / 2, false))).toEqual(['transform']);
    expect(Object.keys(glowStyle(scene, travel / 2, size))).toEqual(['transform']);
  });

  it('with reduced motion the character stays at the top and the card solid', () => {
    expect(characterStyle(scene, travel, true)).toEqual(characterStyle(scene, 0, false));
    expect(solidOpacity(1, true)).toBe(1);
  });
});

describe('the fades', () => {
  it('the oval fades to its token strength: solid 1 - k over a see-through middle', () => {
    const strength = Number(colors.cardSeeThrough.match(/([\d.]+)\)$/)?.[1]);

    for (const k of [0, 0.3, 1]) {
      const alpha = 1 - (1 - solidOpacity(k, false)) * (1 - strength);
      expect(alpha).toBeCloseTo(1 - (1 - strength) * k);
    }
  });

  it('the big line fades out before the small header fades in', () => {
    expect([bigOpacity(0), bigOpacity(0.5), smallOpacity(0.5)]).toEqual([1, 0, 0]);
    expect(smallOpacity(1)).toBeCloseTo(1);
  });

  it('the header links can be tapped until they are almost gone', () => {
    expect([tappable(0), tappable(0.4), tappable(0.42)]).toEqual([true, true, false]);
  });
});

describe('headerShift', () => {
  it('pins a header that fits from the first pixel', () => {
    expect([0, 1, 300].map((y) => headerShift(y, 420, 763))).toEqual([0, 1, 300]);
    expect(headerShift(50, 763, 763)).toBe(50);
  });

  it('lets a header taller than the scroll area scroll by the difference, then pins it', () => {
    const [helloH, V] = [299, 261];

    expect([0, 20, 38, 39, 200].map((y) => headerShift(y, helloH, V))).toEqual([0, 0, 0, 1, 162]);
    expect(helloH - (38 - headerShift(38, helloH, V))).toBe(V);
  });
});

describe('a very low window', () => {
  const low = { P: 800, V: 80, helloH: 250, safeTop: 24, windowHeight: 160, wide: false };

  it('keeps the end scale that of a 100 high room, never negative', () => {
    const scene = buildScene(low, STAND_INS.wide);

    expect(scene.h * scene.s).toBeCloseTo(54);
    expect(glowSize(scene, { width: 800, height: 160 }).height).toBeGreaterThan(0);
  });

  it('gives the card no negative height', () => {
    expect(cardMinHeight(low.V, low.safeTop)).toBe(0);
  });
});

describe('layoutFor', () => {
  it.each([
    [320, false, 20, 3],
    [390, false, 20, 4],
    [600, false, 50, 4],
    [1200, true, 12, 4],
  ])('at %i wide', (width, wide, gutter, dayColumns) => {
    expect(layoutFor(width)).toEqual({ wide, gutter, dayColumns });
  });
});
