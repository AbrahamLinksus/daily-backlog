/**
 * @jest-environment node
 */
// Plain geometry only.
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { appendFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  drawings,
  makeRepo,
  PUPIL,
  put,
  read,
  removeRepo,
  root,
  run,
  SQUARE,
  STATES,
  SVG,
  WHITE,
  XML,
} from './crew-repo';

function viewBoxOf(shape: object) {
  put(drawings([shape]));
  run();
  return /viewBox="([^"]+)"/.exec(read(`${SVG}/started.svg`))?.[1];
}

beforeEach(makeRepo);
afterEach(removeRepo);

describe('build-crew output', () => {
  it('build-crew from test shapes writes three SVG files and one vector per state', () => {
    expect(run().status).toBe(0);

    const svgs = STATES.flatMap((s) => [`${s}.svg`, `${s}-back.svg`, `${s}-front.svg`]);
    expect(readdirSync(join(root, SVG)).sort()).toEqual([...svgs, 'crew-eyes.json'].sort());
    expect(readdirSync(join(root, XML)).sort()).toEqual(STATES.map((s) => `crew_${s}.xml`).sort());
  });

  it('build-crew splits the layers and gives them the view box of the whole drawing', () => {
    run();
    const [whole, back, front] = ['', '-back', '-front'].map((part) =>
      read(`${SVG}/started${part}.svg`),
    );
    const tags = (svg: string) => svg.match(/<(path|circle) /g)?.length;

    expect([tags(whole ?? ''), tags(back ?? ''), tags(front ?? '')]).toEqual([4, 1, 1]);
    for (const svg of [whole, back, front]) expect(svg).toContain('viewBox="10 20 63 53"');
  });
});

describe('build-crew SVG shapes and eyes', () => {
  it('build-crew writes an SVG shape with all its attributes', () => {
    run();

    expect(read(`${SVG}/started-front.svg`)).toContain(
      '  <path d="M20 70h50" fill="none" stroke="#abcdef" stroke-width="6" ' +
        'stroke-linecap="round"/>\n',
    );
  });

  it('build-crew writes the eyes in drawing order, measured from the cropped corner', () => {
    const glint = { ...WHITE, cx: 31, r: 1 };
    put({ ...drawings([SQUARE, WHITE, PUPIL, glint]), given_up: [SQUARE] });
    run();
    const eyes = JSON.parse(read(`${SVG}/crew-eyes.json`));

    expect(Object.keys(eyes)).toEqual(STATES);
    expect(eyes.given_up).toEqual({ width: 40, height: 40, eyes: [] });
    expect(eyes.started).toEqual({
      width: 40,
      height: 40,
      eyes: [
        { pupil: false, cx: 20, cy: 20, r: 8, fill: '#fff' },
        { pupil: true, cx: 20, cy: 20, r: 3, fill: '#15131C' },
        { pupil: false, cx: 21, cy: 20, r: 1, fill: '#fff' },
      ],
    });
  });
});

describe('build-crew Android vector', () => {
  it('build-crew writes a vector that moves the cropped corner to the origin', () => {
    run();
    const xml = read(`${XML}/crew_started.xml`);

    expect(xml).toContain('android:viewportWidth="63"');
    expect(xml).toContain('android:translateX="-10" android:translateY="-20"');
    expect(xml).toContain('android:pathData="M22,40a8,8 0 1,0 16,0a8,8 0 1,0 -16,0z"');
    expect(xml).toContain(
      '<path android:pathData="M20 70h50" android:strokeColor="#abcdef" ' +
        'android:strokeWidth="6" android:strokeLineCap="round"/>',
    );
  });

  it('build-crew run twice gives the same text with LF line ends', () => {
    run();
    const first = read(`${XML}/crew_all_done.xml`);
    run();

    expect(read(`${XML}/crew_all_done.xml`)).toBe(first);
    expect(first).not.toContain('\r');
  });
});

const stroked = {
  layer: 'back',
  fill: 'none',
  stroke: '#000',
  'stroke-width': 4,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
};
const path = (d: string) => ({ ...stroked, type: 'path', d });

describe('build-crew view box', () => {
  it.each([
    ['a filled ellipse', { ...SQUARE, type: 'ellipse', d: undefined, cx: 5, cy: 5, rx: 3, ry: 2 }],
  ])('build-crew view box of %s touches its edges', (_, shape) => {
    expect(viewBoxOf(shape)).toBe('2 3 6 4');
  });

  it.each([
    ['a stroked circle', { ...stroked, type: 'circle', cx: 0, cy: 0, r: 10 }, '-12 -12 24 24'],
    ['a quadratic curve', path('M0 0q10 20 20 0'), '-2 -2 24 14'],
    ['a smooth quadratic', path('M0 0Q10 20 20 0T40 0'), '-2 -12 44 24'],
    ['a cubic curve', path('M0 0c0 40 40 40 40 0'), '-2 -2 44 34'],
    ['a smooth cubic', path('M0 0C0 40 40 40 40 0S80-40 80 0'), '-2 -32 84 64'],
    ['two subpaths', path('M10 10V0M30,10 30,0'), '8 -2 24 14'],
    ['a lone move', path('M0 0h10M99 99'), '-2 -2 14 4'],
    ['a line after Z', path('m5 5h10v10zl-5 0'), '-2 3 19 14'],
    ['a curve peaking at a third', path('M0 0Q5 1 10-1'), '-2 -3 14 5.334'],
    [
      'a closed path without a cap',
      { ...path('M0 0h8v8z'), 'stroke-linecap': undefined },
      '-2 -2 12 12',
    ],
  ])('build-crew view box of %s includes the stroke', (_, shape, box) => {
    expect(viewBoxOf(shape)).toBe(box);
  });
});

describe('build-crew --check', () => {
  const check = () => run('--check');

  it('build-crew --check right after a build passes', () => {
    run();

    expect(check().status).toBe(0);
  });

  it.each([
    ['the eye file was edited', () => appendFileSync(join(root, SVG, 'crew-eyes.json'), ' ')],
    ['an SVG was edited', () => appendFileSync(join(root, SVG, 'started.svg'), 'x')],
    ['a vector is missing', () => rmSync(join(root, XML, 'crew_started.xml'))],
    ['the shapes changed', () => put(drawings([SQUARE]))],
    ['there is an extra SVG', () => writeFileSync(join(root, SVG, 'old.svg'), '')],
    ['there is an extra vector', () => writeFileSync(join(root, XML, 'crew_old.xml'), '')],
  ])('build-crew --check when %s fails', (_, change) => {
    run();
    change();

    expect(check().status).toBe(1);
  });

  it('build-crew --check leaves other drawables alone', () => {
    run();
    writeFileSync(join(root, XML, 'ic_tick.xml'), '');

    expect(check().status).toBe(0);
  });
});

describe('build-crew --check messages', () => {
  it('build-crew --check says how to fix a stale and an extra file', () => {
    run();
    put(drawings([SQUARE]));
    writeFileSync(join(root, SVG, 'old.svg'), '');

    const { output } = run('--check');

    expect(output).toContain('old.svg is an extra file, delete it');
    expect(output).toContain('run: node scripts/build-crew.mjs');
  });
});
