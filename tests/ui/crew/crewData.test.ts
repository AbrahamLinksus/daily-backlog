/** Holds assets/crew/crew.json against `CREW` in the prototype, shape by shape. */
import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { CREW_ART } from '../../../src/ui/crew/art';

type Attributes = Record<string, string>;
type Shape = Record<string, string | number>;

const REPO = join(__dirname, '../../..');
const read = (path: string) => readFileSync(join(REPO, path), 'utf8');
const NUMBERS = ['cx', 'cy', 'r', 'rx', 'ry', 'stroke-width'];

function prototypeDrawings(): string[] {
  const html = read('docs/design/prototype.html');
  const list = /const CREW=(\[.*?\]), BUNDLED=/.exec(html)?.[1];
  return JSON.parse(list ?? '[]');
}

const attributesOf = (text: string): Attributes =>
  Object.fromEntries([...text.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

/** The shapes in drawing order, each with what its group gives it. */
function shapesOf(svg: string) {
  const shapes: { type: string; attributes: Attributes }[] = [];
  let group: Attributes = {};
  for (const [, closing, type = '', text = ''] of svg.matchAll(/<(\/?)(\w+)([^>]*)>/g)) {
    if (type === 'g') group = closing ? {} : attributesOf(text);
    else if (type !== 'svg') {
      shapes.push({ type, attributes: { ...group, ...attributesOf(text) } });
    }
  }
  return shapes;
}

const expected = ({ type, attributes }: ReturnType<typeof shapesOf>[number]): Shape => {
  const entries = Object.entries(attributes).map(([key, value]) => [
    key,
    NUMBERS.includes(key) ? Number(value) : value,
  ]);
  // Only the eyelid lines name no fill. A straight line has no area, so "none" looks the same.
  const fill = /^M\S+ \S+h\S+$/.test(attributes.d ?? '') ? { fill: 'none' } : {};
  return { type, ...fill, ...Object.fromEntries(entries) };
};

const isEye = (shape: Shape) =>
  shape.type === 'circle' && (shape.fill === '#fff' || shape.fill === '#15131C');
const layerOf = (shape: Shape, afterEyes: boolean) => {
  if (isEye(shape)) return shape.fill === '#fff' ? 'white' : 'pupil';
  return afterEyes ? 'front' : 'back';
};

const drawings = prototypeDrawings();
const data: Record<string, Shape[]> = JSON.parse(read('assets/crew/crew.json'));
const STATES = Object.keys(CREW_ART);
const CASES = STATES.map((state, index) => [state, drawings[index] ?? ''] as const);

describe('crew.json', () => {
  it('crew.json holds the six drawings of the prototype and no other', () => {
    expect(drawings).toHaveLength(6);
    expect(Object.keys(data)).toEqual(STATES);
  });

  it.each(CASES)('crew.json %s has every shape, colour and number unchanged', (state, svg) => {
    const ported = (data[state] ?? []).map(({ layer: _, ...shape }) => shape);

    expect(ported).toEqual(shapesOf(svg).map(expected));
  });

  it.each(CASES)('crew.json %s marks the eyes, and what follows them as front', (state, svg) => {
    const shapes = shapesOf(svg).map(expected);
    const first = shapes.findIndex(isEye);

    const layers = shapes.map((shape, i) => layerOf(shape, first >= 0 && i > first));

    expect((data[state] ?? []).map((shape) => shape.layer)).toEqual(layers);
  });
});
