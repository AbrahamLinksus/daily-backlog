/** Review of T-49: the smaller cases around a change of database. */
import { expect, it, jest } from '@jest/globals';

import { NotionOfflineError, StoreBusyError, UnsentChangesError } from '../../../src/domain/errors';
import { action } from '../../fakes/fakeNative';
import { BACKLOG, connected, connection, connectTo, fresh, OTHER, rowsIn } from './connectSetup';
import { caught, change, lose } from './oldSetup';
import type { Synced } from './syncSetup';

/** A widget tick recorded while the old database is read. */
function tickDuringRead(s: Synced, taskId: string) {
  const read = s.notion.queryRange.bind(s.notion);
  s.notion.queryRange = async (...args) => {
    s.notion.queryRange = read;
    s.native.pending = [action({ taskId, at: s.clock.value.ms })];
    return read(...args);
  };
}

it('a tick made while the old database is read refuses the change', async () => {
  const { s, tasks } = await connected('One');
  tickDuringRead(s, tasks[0]?.id ?? '');

  await expect(change(s)).rejects.toThrow(UnsentChangesError);

  expect(await s.tasks()).toMatchObject([{ done: true }]);
  expect(await s.store.setting('dataSourceId')).toBe(BACKLOG.id);
});

it('a refusal for unsent changes never touches the stored key', async () => {
  const { s, tasks } = await connected('One');
  await s.edit(tasks[0]?.id ?? '', { title: 'Edited' });
  await s.sync.connect('test-key-2');
  const set = jest.spyOn(s.vault, 'set');

  await expect(s.sync.choose(OTHER)).rejects.toThrow(UnsentChangesError);

  expect(set).not.toHaveBeenCalled();
});

it('a publish that fails keeps the new connection and logs no message', async () => {
  const { s } = await connected('One');
  jest
    .spyOn(s.publisher, 'publish')
    .mockRejectedValueOnce(new Error(`widget ${OTHER.id} test-key`));

  await change(s);

  expect(await connection(s)).toMatchObject({ database: OTHER.id, state: 'ok' });
  const logged = JSON.stringify(s.logger.lines);
  expect(logged).toContain('sync.failed');
  expect(logged).not.toContain(OTHER.id);
});

it('a tick made while a gone database is read goes to the new one', async () => {
  const { s, tasks } = await connected('One');
  lose(s);
  tickDuringRead(s, tasks[0]?.id ?? '');

  await change(s, true);

  const [row] = [...s.notion.rows.values()].filter((one) => one.dataSourceId === OTHER.id);
  expect(row?.task.fields.done).toBe(true);
});

it('an edit made while the key is saved refuses the change and keeps the old key', async () => {
  const { s, tasks } = await connected('One');
  await s.sync.connect('test-key-2');
  const set = s.vault.set.bind(s.vault);
  s.vault.set = async (key) => {
    s.vault.set = set;
    await s.edit(tasks[0]?.id ?? '', { title: 'Meanwhile' });
    await set(key);
  };

  await expect(s.sync.choose(OTHER)).rejects.toThrow(UnsentChangesError);

  expect(await connection(s)).toMatchObject({ key: 'test-key', database: BACKLOG.id });
  expect(await s.titles()).toEqual(['Meanwhile']);
});

it('the new database is published before its first sync', async () => {
  const { s } = await connected('One');
  s.notion.seed({ title: 'New' }, OTHER.id);
  const publish = s.publisher.publish.bind(s.publisher);
  const seen: { calls: number; titles: string[] }[] = [];
  s.publisher.publish = async () => {
    const queries = s.notion.calls.filter((call) => call === 'queryRange').length;
    seen.push({ calls: queries, titles: await s.titles() });
    return publish();
  };
  s.notion.calls.length = 0;

  await change(s);

  // Only the old database has been read, and its tasks are gone from the phone.
  expect(seen[0]).toEqual({ calls: 1, titles: [] });
});

it('a save that reports a failure after it was done keeps the new key', async () => {
  const { s } = await connected('One');
  await s.sync.connect('test-key-2');
  const mutate = s.store.mutate.bind(s.store);
  const set = s.vault.set.bind(s.vault);
  s.vault.set = async (key) => {
    s.vault.set = set;
    await set(key);
    jest.spyOn(s.store, 'mutate').mockImplementationOnce(async (work) => {
      await mutate(work);
      throw new StoreBusyError('busy');
    });
  };

  await expect(s.sync.choose(OTHER)).rejects.toThrow(StoreBusyError);

  expect(await connection(s)).toMatchObject({ key: 'test-key-2', database: OTHER.id });
});

it('disconnect ends the wait of the new key that connect is in', async () => {
  const s = await fresh();
  const newKey = Object.create(s.notion) as typeof s.notion;
  let release = (): void => {};
  const cancelled = jest.fn(() => release());
  newKey.cancelWaits = cancelled;
  newKey.findDataSources = () =>
    new Promise((_, reject) => (release = () => reject(new NotionOfflineError('/fake'))));
  s.deps.notionFor = () => newKey;
  const listing = caught(s.sync.connect('test-key'));
  await new Promise((done) => setImmediate(done));

  const off = s.sync.disconnect();

  expect(cancelled).toHaveBeenCalled();
  await off;
  expect(await listing).toBeInstanceOf(NotionOfflineError);
});

it('the first sync of the new database reads with the new key', async () => {
  const s = await fresh();
  const keys: (string | null)[] = [];
  const read = s.notion.queryRange.bind(s.notion);
  s.notion.queryRange = async (...args) => {
    keys.push(s.vault.key);
    return read(...args);
  };

  await connectTo(s, BACKLOG, 'test-key-2');

  expect(keys).toEqual(['test-key-2']);
});

it('a failure that quotes the database puts neither id nor key in the log', async () => {
  const { s } = await connected('One');
  const quoted = async (ds: string): Promise<never> => {
    throw new NotionOfflineError(`/v1/data_sources/${ds}/query`);
  };
  await s.sync.connect('test-key-2');
  s.notion.queryRange = quoted;

  await expect(s.sync.choose(OTHER)).rejects.toThrow(NotionOfflineError);
  await s.sync.syncNow('open');
  await s.sync.choose(BACKLOG);

  const logged = JSON.stringify(s.logger.lines);
  expect(logged).toContain('sync.failed');
  for (const secret of [BACKLOG.id, OTHER.id, 'test-key']) expect(logged).not.toContain(secret);
  expect(rowsIn(s, OTHER.id)).toEqual([]);
});
