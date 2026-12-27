/** The speed test's entry over the real container, with `fakeDevice` for the phone. */
import { beforeEach, expect, it, jest } from '@jest/globals';

import { dayOf } from '../../src/domain/dates';

const fake = () => jest.requireActual<typeof import('./fakeDevice')>('./fakeDevice');
jest.mock('expo', () => fake().expoModule);
jest.mock('expo-file-system', () => fake().fileSystemModule);
jest.mock('expo-sqlite', () => fake().sqliteModule);
// index.ts starts the screens; here only the store behind them matters.
jest.mock('../../index', () => ({}));

function start(entry: string | null) {
  jest.resetModules();
  if (entry) jest.requireActual(entry);
  const { getContainer } =
    jest.requireActual<typeof import('../../src/app/container')>('../../src/app/container');
  return getContainer();
}

const unsent = async (app: Awaited<ReturnType<typeof start>>) =>
  app.store.mutate((tx) => tx.outbox.all());

beforeEach(() => {
  fake().device.folder = '';
});

it('a normal start leaves an empty store empty', async () => {
  const app = await start(null);

  expect(await app.store.all()).toEqual([]);
});

it('the speed test start fills the store, and no change of a made-up task is queued', async () => {
  const app = await start('../../src/app/speedTest/entry');
  const tasks = await app.store.all();
  const [a, b, c, d] = tasks.filter((t) => !t.done).map((t) => t.id);

  await app.actions.setDone(a ?? '', true);
  await app.actions.edit(b ?? '', { title: 'Changed', notes: '', deadline: null });
  await app.actions.schedule(c ?? '', dayOf(2027, 1, 5), null);
  await app.actions.remove(d ?? '');

  expect(tasks).toHaveLength(5000);
  expect((await app.store.all()).find((t) => t.id === a)?.done).toBe(true);
  expect(await app.store.all()).toHaveLength(4999);
  expect(await unsent(app)).toEqual([]);

  // A task typed in by hand is the owner's, and is queued as always.
  const added = await app.actions.add({ title: 'Mine', day: null, time: null, deadline: null });
  expect((await unsent(app)).map((entry) => entry.taskId)).toEqual([added.task?.id]);
});

it('the speed test start never takes a backup folder, so no made-up task is written out', async () => {
  const app = await start('../../src/app/speedTest/entry');

  await app.store.mutate((tx) => tx.setSetting('backupFolderUri', 'content://made-up/folder'));

  expect(await app.store.setting('backupFolderUri')).toBeNull();
});
