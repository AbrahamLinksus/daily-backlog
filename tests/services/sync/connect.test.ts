/** Connect Notion: the key and the database are checked before anything is saved (LLD §5.5). */
import { expect, it, jest } from '@jest/globals';

import {
  KeyVaultError,
  MissingColumnError,
  NoAccessError,
  NotionOfflineError,
  StoreBusyError,
} from '../../../src/domain/errors';
import { connectText, syncText } from '../../../src/domain/textSync';
import { connectMessage } from '../../../src/services/sync/connect';
import { BACKLOG, connected, connection, connectTo, fresh, OTHER } from './connectSetup';
import { addTask } from './pushSetup';

const NOTHING = { key: null, database: null, name: null, state: 'not_connected' };
const FIRST = { key: 'test-key', database: BACKLOG.id, name: 'Backlog' };

const failure = (work: Promise<unknown>) =>
  work.then(
    () => {
      throw new Error('did not fail');
    },
    (error: unknown) => error,
  );

it('connect with a good key lists the databases and saves nothing', async () => {
  const s = await fresh();

  expect(await s.sync.connect('test-key')).toEqual([BACKLOG, OTHER]);

  expect(await connection(s)).toEqual(NOTHING);
});

it('connect with a wrong key gives the plain error and leaves the connection', async () => {
  const { s } = await connected('One');
  const before = await connection(s);

  const error = await failure(s.sync.connect('wrong'));

  expect(error).toBeInstanceOf(NoAccessError);
  expect(connectMessage('connect', error)).toBe(connectText.wrongKey);
  expect(await connection(s)).toEqual(before);
  await expect(s.sync.choose(OTHER)).rejects.toThrow(NoAccessError);
});

it('connect with a blank key asks Notion nothing', async () => {
  const s = await fresh();

  await expect(s.sync.connect('  \n')).rejects.toThrow(NoAccessError);

  expect(s.notion.calls).toEqual([]);
});

it('connect offline gives the offline sentence', async () => {
  const s = await fresh();
  s.notion.fail('offline');

  const error = await failure(s.sync.connect('test-key'));

  expect(error).toBeInstanceOf(NotionOfflineError);
  expect(connectMessage('connect', error)).toBe(connectText.offline);
  expect(await connection(s)).toEqual(NOTHING);
});

it('connect with no database shared gives an empty list', async () => {
  const s = await fresh();
  s.notion.empty = true;

  expect(await s.sync.connect('test-key')).toEqual([]);

  expect(await connection(s)).toEqual(NOTHING);
});

it('choose saves the key and the database and answers the count', async () => {
  const s = await fresh();
  s.notion.seed({ title: 'One' });
  s.notion.seed({ title: 'Two' });

  await s.sync.connect('  test-key\n');
  expect(await s.sync.choose(BACKLOG)).toEqual({ count: 2 });

  expect(await connection(s)).toEqual({ ...FIRST, state: 'ok' });
});

it('choose before connect saves nothing', async () => {
  const s = await fresh();

  await expect(s.sync.choose(BACKLOG)).rejects.toThrow(NoAccessError);

  expect(await connection(s)).toEqual(NOTHING);
});

it('choose a database that is not shared saves nothing', async () => {
  const s = await fresh();
  await s.sync.connect('test-key');
  s.notion.unshared = true;

  const error = await failure(s.sync.choose(BACKLOG));

  expect(connectMessage('choose', error)).toBe(connectText.noAccess);
  expect(await connection(s)).toEqual(NOTHING);
});

it.each([
  ['a renamed title column', 'Name', undefined],
  ['a missing column', 'Plain labels', undefined],
  ['a column of another type', 'Source', 'rich_text'],
])('choose with %s names it and saves nothing', async (_what, name, type) => {
  const s = await fresh();
  await s.sync.connect('test-key');
  if (type) s.notion.columns[name] = type;
  else s.notion.renameColumn(name, 'Something');

  const error = await failure(s.sync.choose(BACKLOG));

  expect(error).toBeInstanceOf(MissingColumnError);
  expect(connectMessage('choose', error)).toBe(connectText.missingColumn(name));
  expect(await connection(s)).toEqual(NOTHING);
  expect(s.notion.calls).not.toContain('createPage');
});

it('choose the second of two databases with one name saves that one', async () => {
  const s = await fresh();

  await connectTo(s, OTHER);

  expect(await s.store.setting('dataSourceId')).toBe(OTHER.id);
});

it('choose with secure storage failing saves no database', async () => {
  const s = await fresh();
  await s.sync.connect('test-key');
  s.vault.broken = true;

  await expect(s.sync.choose(BACKLOG)).rejects.toThrow(KeyVaultError);

  expect(await connection(s)).toEqual(NOTHING);
});

it('choose that cannot save the database puts the old key back', async () => {
  const { s } = await connected('One');
  await s.sync.connect('test-key-2');
  jest.spyOn(s.store, 'mutate').mockRejectedValueOnce(new StoreBusyError('busy'));

  await expect(s.sync.choose(BACKLOG)).rejects.toThrow(StoreBusyError);

  expect(s.vault.key).toBe('test-key');
});

it('a key without write rights connects, and the first send says no access', async () => {
  const s = await fresh();
  await addTask(s);
  jest
    .spyOn(s.notion, 'createPage')
    .mockRejectedValue(new NoAccessError('/fake', 403, 'restricted_resource'));

  await connectTo(s);

  expect(await s.state()).toEqual({ kind: 'no_access' });
  expect(await s.queued()).toHaveLength(1);
});

it('a key revoked later gives no access and removes nothing', async () => {
  const { s } = await connected('One');
  s.notion.fail('wrong_key');

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'no_access' });

  expect(syncText.noAccess).toBe("Notion won't let the app in. Check the key in Settings.");
  expect(await s.titles()).toEqual(['One']);
});

it('neither the key nor the database id reaches the log, the key nowhere in the store', async () => {
  const s = await fresh();
  await addTask(s);
  await connectTo(s);
  await s.sync.disconnect();
  const settings = await Promise.all(
    (['databaseName', 'sync', 'dataSourceId'] as const).map((key) => s.store.setting(key)),
  );

  const logged = JSON.stringify(s.logger.lines);
  expect(logged).not.toContain('test-key');
  expect(logged).not.toContain(BACKLOG.id);
  expect(JSON.stringify([settings, await s.tasks(), await s.queued()])).not.toContain('test-key');
});

it('a refused key forgets the one checked before it', async () => {
  const s = await fresh();
  await s.sync.connect('test-key');
  await expect(s.sync.connect('wrong')).rejects.toThrow(NoAccessError);

  await expect(s.sync.choose(BACKLOG)).rejects.toThrow(NoAccessError);

  expect(await connection(s)).toEqual(NOTHING);
});
