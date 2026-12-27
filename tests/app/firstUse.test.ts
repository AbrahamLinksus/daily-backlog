/**
 * The owner's first use through the real container: tasks on the phone, connect, choose. Each task
 * is sent once (T-94).
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { FAKE_SOURCE } from '../fakes/FakeNotion';

const fake = () => jest.requireActual<typeof import('./fakeDevice')>('./fakeDevice');
jest.mock('expo', () => fake().expoModule);
jest.mock('expo-file-system', () => fake().fileSystemModule);
jest.mock('expo-sqlite', () => fake().sqliteModule);
jest.mock('expo/fetch', () => fake().fetchModule);
jest.mock('expo-secure-store', () => fake().secureStoreModule);

/** One Notion for every process of a test. */
let mockNotion: import('../fakes/FakeNotion').FakeNotion;
jest.mock('../../src/adapters/notion/notionClient', () => ({
  NotionClient: function NotionClient() {
    return mockNotion;
  },
}));

const DATABASE = { id: FAKE_SOURCE, name: 'Backlog' };

/** A new process. `before`: the phone it runs on, with its database and secure storage. */
async function start(before?: { folder: string; keys: Map<string, string> }) {
  jest.resetModules();
  const phone = fake();
  if (before) {
    phone.device.folder = before.folder;
    for (const [name, value] of before.keys) phone.keyStore.items.set(name, value);
  }
  // The first process makes the one Notion; its errors are that process's own classes.
  if (!before) newNotion();
  const app = <T>(path: string) => jest.requireActual<T>(`../../src/app/${path}`);
  const { getContainer } = app<typeof import('../../src/app/container')>('container');
  const { runDrainTask } = app<typeof import('../../src/app/headless')>('headless');
  return { ...phone, app: await getContainer(), runDrainTask };
}

type Phone = Awaited<ReturnType<typeof start>>;

const restart = (phone: Phone) =>
  start({ folder: phone.device.folder, keys: new Map(phone.keyStore.items) });

function newNotion() {
  const { FakeNotion } =
    jest.requireActual<typeof import('../fakes/FakeNotion')>('../fakes/FakeNotion');
  mockNotion = new FakeNotion();
  mockNotion.nowMs = Date.now();
}

let phone: Phone;
beforeEach(async () => {
  phone = await start();
});

async function add(title: string, when: { day?: boolean; time?: boolean } = {}) {
  const day = when.day || when.time ? phone.app.clock.now().day : null;
  const time = when.time ? ('23:59' as never) : null;
  const added = await phone.app.actions.add({ title, day, time, deadline: null });
  return added.task?.id ?? '';
}

const tick = (taskId: string) => ({
  id: '00000000-0000-4000-8000-b00000000001',
  seq: 1,
  kind: 'complete',
  taskId,
  at: phone.app.clock.now().ms,
  tapDay: phone.app.clock.now().day,
  from: 'widget',
});

const inNotion = () =>
  [...mockNotion.rows.values()]
    .map(({ task }) => [task.fields.title, task.fields.done])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));

const queued = () => phone.app.store.view((view) => view.outbox.all());

/** Four tasks made before Notion is connected, one of them done. */
async function tasksOnThePhone() {
  const ids = {
    plain: await add('No day'),
    today: await add('Today', { day: true }),
    reminder: await add('With a reminder', { time: true }),
    done: await add('Already done', { day: true }),
  };
  await phone.app.actions.setDone(ids.done, true);
  return ids;
}

async function connectAndChoose() {
  await phone.app.sync.connect('test-key');
  return phone.app.sync.choose(DATABASE);
}

const ALL_ONCE = [
  ['Already done', true],
  ['No day', false],
  ['Today', false],
  ['With a reminder', false],
];

describe("the owner's first use", () => {
  it('sends each task once, and no later sync or restart sends one again', async () => {
    await tasksOnThePhone();
    await phone.app.sync.syncNow('manual');
    expect(mockNotion.calls).toEqual([]);

    await expect(connectAndChoose()).resolves.toEqual({ count: 4 });
    await phone.app.sync.syncNow('manual');
    phone = await restart(phone);
    await phone.app.sync.syncNow('open');

    expect(inNotion()).toEqual(ALL_ONCE);
    expect(await queued()).toEqual([]);
    expect(phone.keyStore.items.get('notion_key')).toBe('test-key');
  });

  it('sends each task once with a lost answer, a tick and a restart in between', async () => {
    const ids = await tasksOnThePhone();
    // The first create is saved in Notion, and its answer never arrives.
    mockNotion.loseNextCreate();

    await connectAndChoose();
    expect((await queued()).map((entry) => entry.state)).toEqual(['uncertain']);
    phone.device.actions = [tick(ids.plain)];
    await phone.runDrainTask(async () => phone.app);
    phone = await restart(phone);
    await Promise.all([phone.app.sync.syncNow('open'), phone.app.sync.syncNow('manual')]);
    await phone.app.sync.syncNow('manual');

    expect(inNotion()).toEqual(
      ALL_ONCE.map(([title, done]) => [title, done || title === 'No day']),
    );
    expect(await queued()).toEqual([]);
    expect(await phone.app.store.all()).toHaveLength(4);
    expect(phone.keyStore.items.get('notion_key')).toBe('test-key');
  });
});
