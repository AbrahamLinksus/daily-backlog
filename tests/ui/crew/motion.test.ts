import { describe, expect, it } from '@jest/globals';

import {
  eyeTransform,
  followed,
  leanFor,
  leanShift,
  pupilTravel,
} from '../../../src/ui/crew/motion';

describe('leanFor', () => {
  it.each([
    [10, 16.7, 3.5],
    [-10, 16.7, -3.5],
    [5, 8.35, 3.5],
    [100, 16.7, 7],
    [-100, 16.7, -7],
  ])('leanFor %s dp in %s ms is %s degrees', (dy, ms, degrees) => {
    expect(leanFor(dy, ms)).toBeCloseTo(degrees);
  });

  it('leanFor after a pause counts the scroll as one frame', () => {
    expect(leanFor(10, 5000)).toBeCloseTo(3.5);
  });
});

describe('leanShift', () => {
  const size = { w: 200, h: 160 };
  const sin = Math.sin((7 * Math.PI) / 180);

  it('leanShift leaning right moves left and up', () => {
    const shift = leanShift(7, 1, size, 0.5);

    expect(shift.left).toBeCloseTo(160 * 0.5 * sin);
    expect(shift.up).toBeCloseTo(50 * sin);
  });

  it('leanShift leaning left only moves up', () => {
    expect(leanShift(-7, 1, size, 0.5)).toEqual({ left: 0, up: expect.closeTo(50 * sin) });
  });

  it('leanShift at the top of the list moves nothing', () => {
    expect(leanShift(7, 0, size, 1)).toEqual({ left: 0, up: 0 });
  });
});

describe('eyeTransform', () => {
  it('eyeTransform moves a pupil up and toward the tasks in drawing units', () => {
    expect(eyeTransform({ x: -5, y: -4 }, 1, 0, 2)).toEqual([
      { translateX: -10 },
      { translateY: -8 },
      { scaleY: 1 },
    ]);
  });

  it('eyeTransform blinks a white without moving it', () => {
    const [x, y, scale] = eyeTransform({ x: 0, y: 0 }, 1, 1, 2);

    expect([Math.abs(x?.translateX ?? 1), Math.abs(y?.translateY ?? 1)]).toEqual([0, 0]);
    expect(scale?.scaleY).toBeCloseTo(0.08);
  });
});

describe('followed', () => {
  it('followed one frame later is clearly on the way, and longer gets further', () => {
    expect(followed(0, 1, 16)).toBeCloseTo(0.33);
    expect(followed(0, 1, 8)).toBeCloseTo(0.18);
    expect(followed(0.5, 0.5, 16)).toBe(0.5);
  });
});

describe('pupilTravel', () => {
  const white = { cx: 0, cy: 0, r: 13 };

  it('pupilTravel with room enough goes the whole way', () => {
    expect(pupilTravel({ cx: 0, cy: 0, r: 4 }, white)).toEqual({ x: -5, y: -4 });
  });

  it('pupilTravel in a tight eye stops at the edge of the white, in the same direction', () => {
    const { x, y } = pupilTravel({ cx: 0, cy: 0, r: 9.1 }, white);

    expect(Math.hypot(x, y)).toBeCloseTo(3.9);
    expect(x / y).toBeCloseTo(5 / 4);
  });
});
