/** Backup as the container builds it, over `fakeDevice`. */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

const fake = () => jest.requireActual<typeof import('./fakeDevice')>('./fakeDevice');
jest.mock('expo', () => fake().expoModule);
jest.mock('expo-file-system', () => fake().fileSystemModule);
jest.mock('expo-sqlite', () => fake().sqliteModule);
jest.mock('expo/fetch', () => fake().fetchModule);
jest.mock('expo-secure-store', () => fake().secureStoreModule);
jest.mock('expo-background-task', () => ({
  BackgroundTaskResult: { Success: 1, Failed: 2 },
}));

const FOLDER = 'content://made-up.cloud/tree/a1';

async function start() {
  jest.resetModules();
  const phone = fake();
  const listeners: ((state: string) => void)[] = [];
  const { AppState } = jest.requireActual<typeof import('react-native')>('react-native');
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    listeners.push(listener as (state: string) => void);
    return { remove: () => undefined };
  });
  const { getContainer } =
    jest.requireActual<typeof import('../../src/app/container')>('../../src/app/container');
  const app = await getContainer();
  const appState = (state: string) => listeners.forEach((listener) => listener(state));
  return { ...phone, app, appState };
}

let phone: Awaited<ReturnType<typeof start>>;
beforeEach(async () => {
  phone = await start();
});
afterEach(() => {
  jest.useRealTimers();
});

/** Through the folder picker, its check and the saving of the choice. */
async function chooseFolder() {
  phone.device.pick = async () => ({ uri: FOLDER });
  await phone.app.backup.chooseFolder();
}

async function until(done: () => Promise<boolean>) {
  while (!(await done())) await new Promise((resolve) => setTimeout(resolve, 5));
}

/** Today's file is in the folder, holds the app's backup, and is recorded as saved. */
async function expectSaved() {
  const { day } = phone.app.clock.now();
  expect(await phone.app.store.setting('lastBackup')).toEqual({ day, ok: true });
  const listing = JSON.parse(await phone.backupFolder.listFolder()) as {
    files: { name: string }[];
  };
  expect(listing.files.map((file) => file.name)).toEqual([`backlog-${day}.json`]);
  expect(JSON.parse(phone.backupFolder.texts()[0] ?? '')).toMatchObject({
    app: 'daily-backlog',
    day,
  });
}

describe('the daily backup', () => {
  const recorded = async () => (await phone.app.store.setting('lastBackup')) !== null;

  it("writes today's file in the chosen folder when the app opens", async () => {
    const { startDrainTriggers } =
      jest.requireActual<typeof import('../../src/app/triggers')>('../../src/app/triggers');
    await chooseFolder();

    startDrainTriggers(async () => phone.app, { addEventListener: () => undefined });
    await until(recorded);

    expect(await phone.app.store.setting('backupFolderUri')).toBe(FOLDER);
    await expectSaved();
  });

  it("writes today's file in the background task, after the publish", async () => {
    const { runBackgroundTask } = jest.requireActual<typeof import('../../src/app/background')>(
      '../../src/app/background',
    );
    await chooseFolder();

    await runBackgroundTask(async () => phone.app);

    expect(phone.device.published.length).toBeGreaterThan(0);
    await expectSaved();
  });
});

describe('the pickers of the container', () => {
  /** A picker that never answers until told. */
  function neverAnswered() {
    let choose: (value: { uri: string }) => void = () => undefined;
    phone.device.pick = () => new Promise((resolve) => (choose = resolve));
    return (uri: string) => choose({ uri });
  }

  it('share one guard: an open one keeps every other one shut', async () => {
    const choose = neverAnswered();
    const { pickers, backup } = phone.app;

    const waiting = pickers.pickSound();
    const second = await backup.chooseFile();
    await backup.chooseFolder();
    choose('content://made-up/sound');

    expect(second).toBeNull();
    expect(phone.device.picks).toBe(1);
    await expect(waiting).resolves.toBe('content://made-up/sound');
    expect(await phone.app.store.setting('backupFolderUri')).toBeNull();
  });

  it('open again once the app is back in front and the old one stays unanswered', async () => {
    jest.useFakeTimers();
    neverAnswered();
    void phone.app.pickers.pickSound();

    phone.appState('background');
    phone.appState('active');
    await jest.advanceTimersByTimeAsync(2_000);
    void phone.app.backup.chooseFile();

    expect(phone.device.picks).toBe(2);
  });
});

describe('a restore with no Notion', () => {
  it('picks a file, opens it, plans, saves a private copy and restores', async () => {
    const { app, files, device } = phone;
    const { backup, actions, store } = app;
    await actions.add({ title: 'Made up', day: null, time: null, deadline: null });
    const file = {
      app: 'daily-backlog',
      format: 1,
      createdAt: 0,
      day: '2026-12-24',
      doneSince: '2026-11-24',
      tasks: [],
      settings: {
        morning: '08:00',
        evening: '20:00',
        remindersOn: true,
        hideNamesOnWidget: false,
        characterSoundsOn: true,
      },
    };
    files.set('content://made-up/file', { text: JSON.stringify(file), modified: 0 });
    device.pick = async () => ({ uri: 'content://made-up/file' });

    const opened = await backup.open((await backup.chooseFile()) ?? '');
    const plan = await backup.plan(opened.file);
    const restored = await backup.restore(opened.file, plan);

    expect(restored).toEqual({ kind: 'done' });
    expect(plan.remove.map((task) => task.title)).toEqual(['Made up']);
    expect(await store.all()).toEqual([]);
    expect([...files.keys()].filter((path) => path.includes('safety-copies/'))).toHaveLength(1);
  });
});
