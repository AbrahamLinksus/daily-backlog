/** The headless task with the real services, and what it has to agree on with Kotlin. */
import { afterEach, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DRAIN_LIMIT_MS, runDrainTask } from '../../src/app/headless';
import { action } from '../fakes/fakeNative';
import { servicesFixture } from '../services/setup';

const services = servicesFixture();
const root = join(__dirname, '../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const KOTLIN = 'modules/backlog-native/android/src/main/java/app/dailybacklog/nativekit';

afterEach(() => {
  jest.useRealTimers();
});

it('runDrainTask applies and acknowledges a tap with no screen', async () => {
  const s = await services();
  await s.seed();
  s.native.pending = [action()];

  const changes = { settled: async () => undefined };
  await runDrainTask(async () => ({ publisher: s.publisher, changes }));

  expect(await s.saved()).toMatchObject({ done: true });
  expect(s.native.pending).toEqual([]);
});

it.each([
  ['the store never opens', () => new Promise<never>(() => undefined)],
  [
    'a native call never answers',
    async () => ({
      publisher: { publish: () => new Promise<void>(() => undefined) },
      changes: { settled: async () => undefined },
    }),
  ],
])('when %s, the task ends at 20 s', async (_name, open) => {
  jest.useFakeTimers();
  let ended = false;
  void runDrainTask(open).then(() => (ended = true));

  await jest.advanceTimersByTimeAsync(DRAIN_LIMIT_MS - 1);
  expect(ended).toBe(false);
  await jest.advanceTimersByTimeAsync(1);

  expect(ended).toBe(true);
  expect(jest.getTimerCount()).toBe(0);
});

it('the limit is inside the time Kotlin gives the service, and the task name agrees', () => {
  const service = read(`${KOTLIN}/module/DrainService.kt`);
  const timeout = Number(/TIMEOUT_MS = ([\d_]+)L/.exec(service)?.[1]?.replaceAll('_', ''));
  const name = /TASK = "(\w+)"/.exec(service)?.[1];

  expect(DRAIN_LIMIT_MS).toBeLessThan(timeout);
  expect(read('index.ts')).toContain(`registerHeadlessTask('${name}'`);
});

it('every native function TypeScript calls exists in the Kotlin module', () => {
  const api = read('src/adapters/native/nativeModule.ts');
  const module = read(`${KOTLIN}/module/BacklogNativeModule.kt`);
  const called = [...api.matchAll(/^ {2}(\w+)\(.*Promise</gm)].map((m) => m[1]);
  const defined = [...module.matchAll(/AsyncFunction\("(\w+)"\)/g)].map((m) => m[1]);

  expect(called.sort()).toEqual(defined.sort());
  expect(module).toContain('Name("BacklogNative")');
  expect(module).toContain('ACTIONS_RECORDED = "actionsRecorded"');
});
