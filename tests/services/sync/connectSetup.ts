/** A phone that may or may not be connected, with a second database beside the first. */
import { FAKE_SOURCE } from '../../fakes/FakeNotion';
import { syncFixture, type Synced } from './syncSetup';

export const BACKLOG = { id: FAKE_SOURCE, name: 'Backlog' };
export const OTHER = { id: '00000000-0000-4000-8000-00000000d502', name: 'Backlog' };

const setup = syncFixture();

/** Never connected: no key, no database. */
export async function fresh(): Promise<Synced> {
  const s = await setup();
  s.vault.key = null;
  await s.store.mutate(async (tx) => {
    await tx.setSetting('dataSourceId', null);
    await tx.setSetting('sync', { kind: 'not_connected' });
  });
  s.notion.sources.add(OTHER.id);
  return s;
}

/** Connected to the first database, with these rows already on the phone. */
export async function connected(...titles: string[]) {
  const s = await setup();
  s.notion.sources.add(OTHER.id);
  const tasks = [];
  for (const title of titles) tasks.push(await s.pulled({ title }));
  s.later(2 * 60_000);
  return { s, tasks };
}

export async function connectTo(s: Synced, database = BACKLOG, key = 'test-key') {
  await s.sync.connect(key);
  return s.sync.choose(database);
}

export const connection = async (s: Synced) => ({
  key: s.vault.key,
  database: await s.store.setting('dataSourceId'),
  name: await s.store.setting('databaseName'),
  state: (await s.state()).kind,
});

export const marks = (s: Synced) =>
  s.store.mutate(async (tx) => [
    await tx.sync.mark('asked_empty'),
    await tx.sync.mark('kept_empty'),
  ]);

/** The titles of the rows of one database that are not in the trash. */
export const rowsIn = (s: Synced, ds: string) =>
  [...s.notion.rows.values()]
    .filter((row) => !row.inTrash && row.dataSourceId === ds)
    .map((row) => row.task.fields.title)
    .sort();

export const trashAll = (s: Synced) => s.notion.rows.forEach((row) => (row.inTrash = true));
