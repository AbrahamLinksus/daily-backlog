// A temporary folder with made-up shapes for scripts/build-crew.mjs. Nothing is left in the repo.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export const SCRIPT = resolve(__dirname, '../../scripts/build-crew.mjs');
export const SVG = 'assets/crew/generated';
export const XML = 'modules/backlog-native/android/src/main/res/drawable';
export const STATES = 'nothing_done started over_halfway nearly_there all_done given_up'.split(' ');

export const SQUARE = { layer: 'back', type: 'path', d: 'M10 20h40v40h-40z', fill: '#123456' };
export const WHITE = { layer: 'white', type: 'circle', cx: 30, cy: 40, r: 8, fill: '#fff' };
export const PUPIL = { layer: 'pupil', type: 'circle', cx: 30, cy: 40, r: 3, fill: '#15131C' };
export const LINE = {
  layer: 'front',
  type: 'path',
  d: 'M20 70h50',
  fill: 'none',
  stroke: '#abcdef',
  'stroke-width': 6,
  'stroke-linecap': 'round',
};
export const SHAPES = [SQUARE, WHITE, PUPIL, LINE];
export const drawings = (shapes: unknown[] = SHAPES) =>
  Object.fromEntries(STATES.map((state) => [state, shapes]));

export let root = '';

export function makeRepo() {
  root = mkdtempSync(join(tmpdir(), 'crew-art-'));
  mkdirSync(join(root, 'assets/crew'), { recursive: true });
  put(drawings());
}

export function removeRepo() {
  rmSync(root, { recursive: true, force: true });
}

export const put = (value: unknown) =>
  writeFileSync(join(root, 'assets/crew/crew.json'), JSON.stringify(value));
export const read = (path: string) => readFileSync(join(root, path), 'utf8');

export function run(...args: string[]) {
  const result = spawnSync('node', [SCRIPT, ...args], { cwd: root, encoding: 'utf8' });
  return { status: result.status, output: result.stdout + result.stderr };
}
