/**
 * A start through the real container over `fakeDevice`. Each test has modules of its own, as a new
 * process has.
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const fake = () => jest.requireActual<typeof import('./fakeDevice')>('./fakeDevice');
jest.mock('expo', () => fake().expoModule);
jest.mock('expo-file-system', () => fake().fileSystemModule);
jest.mock('expo-sqlite', () => fake().sqliteModule);
jest.mock('expo/fetch', () => fake().fetchModule);
jest.mock('expo-secure-store', () => fake().secureStoreModule);

/** A new process. `from` is the phone as an earlier one left it. */
function newProcess(from?: ReturnType<typeof fake>) {
  jest.resetModules();
  const phone = fake();
  if (from) {
    phone.device.folder = from.device.folder;
    from.files.forEach((file, path) => phone.files.set(path, file));
  }
  const { getContainer } =
    jest.requireActual<typeof import('../../src/app/container')>('../../src/app/container');
  const { runDrainTask } =
    jest.requireActual<typeof import('../../src/app/headless')>('../../src/app/headless');
  return { ...phone, phone, getContainer, runDrainTask };
}

async function until(done: () => boolean | Promise<boolean>) {
  while (!(await done())) await new Promise((resolve) => setTimeout(resolve, 5));
}

const logged = (files: ReturnType<typeof fake>['files']) => files.get('doc/log.jsonl')?.text ?? '';
const sounds = (published: string[]) =>
  (JSON.parse(published.at(-1) ?? '{}') as { sounds: object }).sounds;

let app: ReturnType<typeof newProcess>;
beforeEach(() => {
  app = newProcess();
});

describe('a start', () => {
  it('opens the database, reads the pack rows, drains, then publishes', async () => {
    await app.runDrainTask(app.getContainer);

    const { calls } = app.device;
    expect(calls.slice(0, 2)).toEqual(['openDatabase', 'readPacks']);
    expect(calls.indexOf('readActions')).toBeGreaterThan(1);
    expect(calls.indexOf('publish')).toBeGreaterThan(calls.indexOf('readActions'));
  });

  it('by the screen and the background task together builds everything once', async () => {
    app.device.packs = ['first.pack.json'];

    const [one, , two] = await Promise.all([
      app.getContainer(),
      app.runDrainTask(app.getContainer),
      app.getContainer(),
    ]);
    await until(async () => (await one.characters.list()).length === 2);

    expect(two).toBe(one);
    const count = (name: string) => app.device.calls.filter((c) => c === name).length;
    expect([count('openDatabase'), count('includedPacks'), count('importPack')]).toEqual([1, 1, 1]);
  });
});

describe('a start with trouble in the packs', () => {
  it.each(['includedPacks', 'importPack'] as const)(
    'does not wait when %s never answers',
    async (call) => {
      app.device.packs = ['first.pack.json'];
      app.device.stuck.add(call);

      await app.runDrainTask(app.getContainer);

      expect(app.device.published).toHaveLength(1);
      expect(await (await app.getContainer()).characters.list()).toHaveLength(1);
    },
  );

  it('with pack rows that cannot be read still starts and publishes', async () => {
    app.device.broken.add('readPacks');

    await app.runDrainTask(app.getContainer);

    await expect(app.getContainer()).resolves.toBeDefined();
    expect(app.device.published).toHaveLength(1);
    expect(logged(app.files)).toContain('pack.load_failed');
    expect(logged(app.files)).not.toContain('start.failed');
  });

  it('with packs that cannot be listed shows The Crew and still publishes', async () => {
    app.device.broken.add('includedPacks');

    await app.runDrainTask(app.getContainer);
    await until(() => logged(app.files).includes('pack.start_failed'));

    expect(app.device.published).toHaveLength(1);
    expect(sounds(app.device.published)).toMatchObject({ packId: 'crew' });
  });
});

describe('a tap with the app closed', () => {
  it('publishes the sounds of the chosen pack in a new process', async () => {
    app.device.packs = ['first.pack.json'];
    const first = await app.getContainer();
    await until(async () => (await first.store.setting('selectedPackId')) !== 'crew');
    const id = await first.store.setting('selectedPackId');

    const later = newProcess(app.phone);
    later.device.stuck.add('includedPacks');
    const { characters } = await later.getContainer();
    // The rows are there as soon as the container is, before any publish.
    expect(characters.soundFor(id, 'nothing_done')).toMatchObject({ kind: 'file' });
    await later.runDrainTask(later.getContainer);

    expect(sounds(later.device.published)).toMatchObject({
      packId: id,
      byState: { nothing_done: { kind: 'file' } },
    });
  });
});

describe('what the container gives the screens', () => {
  it('saves a task, publishes it, and opens the dialogs', async () => {
    const { actions, store, dialogs, reminders } = await app.getContainer();

    const outcome = await actions.add({
      title: 'Water the plants',
      day: null,
      time: null,
      deadline: null,
    });
    await until(() => app.device.published.some((json) => json.includes('"storeSeq":1')));

    expect(await store.all()).toEqual([expect.objectContaining({ id: outcome.task?.id })]);
    expect(await dialogs.pickDate(null, null)).toBe('2026-12-31');
    expect(await dialogs.pickTime(null)).toBeNull();
    expect(reminders).toBeDefined();
  });
});
