/** The sync as the container wires it, over `fakeDevice`. No request leaves this PC. */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const fake = () => jest.requireActual<typeof import('./fakeDevice')>('./fakeDevice');
jest.mock('expo', () => fake().expoModule);
jest.mock('expo-file-system', () => fake().fileSystemModule);
jest.mock('expo-sqlite', () => fake().sqliteModule);
jest.mock('expo/fetch', () => fake().fetchModule);
jest.mock('expo-secure-store', () => fake().secureStoreModule);
jest.mock('expo-background-task', () => ({
  BackgroundTaskResult: { Success: 1, Failed: 2 },
}));

const DATABASE = '00000000-0000-4000-8000-00000000d501';

/** A new process on a new phone. */
async function start() {
  jest.resetModules();
  const phone = fake();
  const app = <T>(path: string) => jest.requireActual<T>(`../../src/app/${path}`);
  const { getContainer } = app<typeof import('../../src/app/container')>('container');
  const { runDrainTask } = app<typeof import('../../src/app/headless')>('headless');
  const { runBackgroundTask } = app<typeof import('../../src/app/background')>('background');
  const { startDrainTriggers } = app<typeof import('../../src/app/triggers')>('triggers');
  const container = await getContainer();
  return { ...phone, app: container, runDrainTask, runBackgroundTask, startDrainTriggers };
}

let phone: Awaited<ReturnType<typeof start>>;
beforeEach(async () => {
  phone = await start();
});

const add = (title: string) =>
  phone.app.actions.add({ title, day: phone.app.clock.now().day, time: null, deadline: null });

async function connect() {
  phone.keyStore.items.set('notion_key', 'made-up-key');
  await phone.app.store.mutate(async (tx) => {
    await tx.setSetting('dataSourceId', DATABASE);
    await tx.setSetting('sync', { kind: 'read_failed' });
  });
}

/** The publish after a change, then the wait and the sync. */
async function settled() {
  await phone.app.publisher.publish();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await phone.app.changes.settled();
}

const tick = (n: number, taskId: string) => ({
  id: `00000000-0000-4000-8000-b${String(n).padStart(11, '0')}`,
  seq: n,
  kind: 'complete',
  taskId,
  at: phone.app.clock.now().ms,
  tapDay: phone.app.clock.now().day,
  from: 'widget',
});

const snapshot = () =>
  (JSON.parse(phone.device.published.at(-1) ?? '{}') as { snapshot: object }).snapshot;

const FILE = {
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
} as const;

describe('before the owner connects', () => {
  it('contacts nothing and reads no key, and the widget keeps its tasks', async () => {
    const { app, device, network, keyStore } = phone;
    phone.startDrainTriggers(async () => app, { addEventListener: () => undefined });
    const added = await add('Water the plants');
    device.actions = [tick(1, added.task?.id ?? '')];

    await phone.runDrainTask(async () => app);
    await phone.runBackgroundTask(async () => app);
    await app.sync.syncNow('manual');
    const plan = await app.backup.plan(FILE as never);

    expect(network.requests).toEqual([]);
    expect(keyStore.reads).toBe(0);
    expect(plan.remove.map((task) => task.title)).toEqual(['Water the plants']);
    expect(snapshot()).toMatchObject({ connected: true });
    expect(device.published.at(-1)).toContain('Water the plants');
  });
});

describe('when connected', () => {
  it('syncs once after ten changes, then hands Kotlin the plan', async () => {
    await connect();
    for (let n = 0; n < 10; n += 1) await add(`Task ${n}`);
    const published = phone.device.published.length;

    await settled();

    expect(phone.network.requests).toHaveLength(1);
    expect((await phone.app.store.setting('sync')).kind).toBe('offline');
    expect(phone.device.published.length).toBeGreaterThan(published + 1);
  });

  it('sends a tick made with the app closed before the task ends', async () => {
    const added = await add('Water the plants');
    await settled();
    await connect();
    phone.device.actions = [tick(1, added.task?.id ?? '')];

    await phone.runDrainTask(async () => phone.app);

    expect(phone.network.requests).toHaveLength(1);
  });
});

describe('the other triggers when connected', () => {
  it('syncs on opening, on Sync now and in the background', async () => {
    await connect();
    const { app, network } = phone;

    phone.startDrainTriggers(async () => app, { addEventListener: () => undefined });
    while (network.requests.length === 0) await new Promise((done) => setTimeout(done, 5));
    await app.sync.syncNow('manual');
    const opened = network.requests.length;
    await phone.runBackgroundTask(async () => app);

    expect(opened).toBeGreaterThanOrEqual(2);
    expect(network.requests.length).toBeGreaterThan(opened);
    expect(network.requests.every((url) => url.startsWith('https://api.notion.com/'))).toBe(true);
  });

  it('needs the network for a restore', async () => {
    await connect();

    await expect(phone.app.backup.plan(FILE as never)).rejects.toMatchObject({
      name: 'NotionOfflineError',
    });
  });
});
