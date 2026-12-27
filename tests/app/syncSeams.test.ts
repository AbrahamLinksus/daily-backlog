/** What the screens call for the sync, through the real container. No request leaves this PC. */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { DATABASE, notionHttp, OTHER } from './fakeNotionHttp';

const fake = () => jest.requireActual<typeof import('./fakeDevice')>('./fakeDevice');
jest.mock('expo', () => fake().expoModule);
jest.mock('expo-file-system', () => fake().fileSystemModule);
jest.mock('expo-sqlite', () => fake().sqliteModule);
jest.mock('expo/fetch', () => fake().fetchModule);
jest.mock('expo-secure-store', () => fake().secureStoreModule);

/** A new phone, connected, with two tasks that came from Notion. */
async function start() {
  jest.resetModules();
  const phone = fake();
  const server = notionHttp();
  phone.notion.answer = server.answer;
  const { getContainer } =
    jest.requireActual<typeof import('../../src/app/container')>('../../src/app/container');
  const app = await getContainer();
  phone.keyStore.items.set('notion_key', 'made-up-key');
  await app.store.mutate(async (tx) => {
    await tx.setSetting('dataSourceId', DATABASE);
    await tx.setSetting('sync', { kind: 'read_failed' });
  });
  server.rows.set(DATABASE, ['One', 'Two']);
  await app.sync.syncNow('open');
  return { app, server, phone };
}

let made: Awaited<ReturnType<typeof start>>;
beforeEach(async () => {
  made = await start();
});

const titles = async () => (await made.app.store.all()).map((task) => task.title).sort();

describe('the empty question', () => {
  it('is counted by pending and answered only for that number', async () => {
    const { app, server } = made;
    server.rows.set(DATABASE, []);
    await app.sync.syncNow('manual');
    const open = await app.sync.pending();

    await expect(app.sync.answerEmpty(true, 1)).resolves.toBe('changed');
    await expect(app.sync.answerEmpty(true, 2)).resolves.toBe('done');

    expect(open).toEqual({ waiting: 0, failed: 0, asked: 2 });
    expect((await app.sync.pending()).asked).toBeNull();
    expect(await titles()).toEqual([]);
  });
});

describe('choosing another database when the old one is gone', () => {
  it('asks first, and with the yes keeps every task and sends it', async () => {
    const { app, server } = made;
    server.gone.add(DATABASE);
    const found = await app.sync.connect('made-up-key');
    const other = found.find((source) => source.id === OTHER);
    if (!other) throw new Error('not listed');

    await expect(app.sync.choose(other)).rejects.toMatchObject({ name: 'OldDatabaseGoneError' });
    expect(server.made()).toBe(0);
    await expect(app.sync.choose(other, { keepAll: true })).resolves.toEqual({ count: 2 });

    expect(server.made()).toBe(2);
    expect(await app.store.setting('dataSourceId')).toBe(OTHER);
    expect((await app.sync.pending()).waiting).toBe(0);
  });
});

describe('the Connect Notion calls', () => {
  it('connect lists with the typed key, saves nothing, and choose saves it', async () => {
    const { app, phone, server } = made;
    server.rows.set(OTHER, []);

    const found = await app.sync.connect(' typed-key\n');
    const before = phone.keyStore.items.get('notion_key');
    const chosen = found.find((source) => source.id === DATABASE);
    if (!chosen) throw new Error('not listed');
    await expect(app.sync.choose(chosen)).resolves.toEqual({ count: 2 });

    expect(found.map((source) => source.id)).toEqual([DATABASE, OTHER]);
    expect(before).toBe('made-up-key');
    expect(phone.keyStore.items.get('notion_key')).toBe('typed-key');
  });

  it('disconnect forgets the key and keeps the tasks', async () => {
    const { app, phone } = made;

    await app.sync.disconnect();

    expect(phone.keyStore.items.has('notion_key')).toBe(false);
    expect((await app.store.setting('sync')).kind).toBe('not_connected');
    expect(await titles()).toEqual(['One', 'Two']);
  });
});
