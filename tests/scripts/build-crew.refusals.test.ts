/**
 * @jest-environment node
 */
// What build-crew refuses, and that it then writes nothing.
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  drawings,
  LINE,
  makeRepo,
  PUPIL,
  put,
  removeRepo,
  root,
  run,
  SHAPES,
  SQUARE,
  WHITE,
} from './crew-repo';

beforeEach(makeRepo);
afterEach(removeRepo);

function expectRefusal(shape: unknown, message: string) {
  put(drawings([shape]));

  const result = run();

  expect(result.status).toBe(1);
  expect(result.output).toContain(message);
  expect(readdirSync(root)).toEqual(['assets']);
}

const filled = (d: string) => ({ ...SQUARE, d });

describe('build-crew path refusals', () => {
  it.each([
    ['text', { layer: 'back', type: 'text', fill: '#000' }, 'cannot be converted'],
    ['a transform', { ...SQUARE, transform: 'rotate(3)' }, 'unknown field transform'],
    ['an arc', filled('M0 0a5 5 0 0 1 10 0'), 'command a is not supported'],
    ['a short command', filled('M0 0L5'), 'needs 2 numbers'],
    ['numbers after Z', filled('M0 0h5z 4'), 'numbers after Z'],
    ['bad path text', filled('M0 0 h5 !'), 'cannot read'],
    ['a path without a move', filled('L1 1'), 'must start with M'],
    ['a path that draws nothing', filled('M1 1'), 'draws nothing'],
    ['two commas', filled('M0,,0h5v5z'), 'cannot read'],
    ['a comma after a command', filled('M,0 0h5v5z'), 'comma in the path data'],
    ['a comma before a command', filled('M0 0,h5v5z'), 'comma in the path data'],
    ['a trailing comma', filled('M0 0h5v5z,'), 'cannot read'],
  ])('build-crew with %s says why and writes nothing', (_, shape, message) => {
    expectRefusal(shape, message);
  });
});

describe('build-crew shape refusals', () => {
  it.each([
    ['a named colour', { ...SQUARE, fill: 'red' }, '"fill" must be'],
    ['a miter join', { ...LINE, d: 'M0 0h5v5' }, '"stroke-linejoin" must be round'],
    ['a flat cap', { ...LINE, 'stroke-linecap': 'butt' }, '"stroke-linecap" must be round'],
    ['an invisible shape', { ...SQUARE, fill: 'none' }, 'no fill and no stroke'],
    ['a zero radius', { ...WHITE, r: 0 }, 'bad "r"'],
    ['a filled line', filled('M0 0h10'), 'paints nothing'],
    ['a filled slanted line', filled('M0 0L5 5 10 10z'), 'paints nothing'],
    ['a flat second subpath', filled('M0 0h5v5zM20 20h9'), 'paints nothing'],
    ['a stroke width without a stroke', { ...SQUARE, 'stroke-width': 'x' }, 'without a "stroke"'],
    [
      'an unneeded bad cap',
      { ...LINE, d: 'M0 0h5v5z', 'stroke-linejoin': 'round', 'stroke-linecap': 'foo' },
      '"stroke-linecap" must be round',
    ],
    ['a white circle marked back', { ...WHITE, layer: 'back', fill: '#FFFFFF' }, 'exactly when'],
    ['a pupil of another colour', { ...PUPIL, fill: '#000' }, 'exactly when'],
    ['a square pupil', { ...SQUARE, layer: 'pupil' }, 'must be a circle'],
    ['an unknown layer', { ...SQUARE, layer: 'middle' }, '"layer" must be'],
  ])('build-crew with %s says why and writes nothing', (_, shape, message) => {
    expectRefusal(shape, message);
  });
});

describe('build-crew file refusals', () => {
  it.each([
    ['a back shape after the eyes', drawings([WHITE, SQUARE]), 'cannot come after the eyes'],
    [
      'a front shape under a later eye',
      drawings([{ ...SQUARE, layer: 'front' }, WHITE]),
      'overlap',
    ],
    ['a missing state', { started: SHAPES }, 'needs a list of shapes'],
    ['an unknown state', { ...drawings(), lost: SHAPES }, 'unknown state lost'],
  ])('build-crew with %s says why', (_, value, message) => {
    put(value);

    expect(run().output).toContain(message);
  });

  it('build-crew with broken JSON says where', () => {
    writeFileSync(join(root, 'assets/crew/crew.json'), '{"started": [}');

    expect(run().output).toMatch(/crew\.json is not valid JSON: .*(position|JSON)/);
  });

  it('build-crew without the shapes file says so', () => {
    rmSync(join(root, 'assets/crew/crew.json'));

    expect(run('--check').output).toContain('crew.json does not exist');
  });
});
