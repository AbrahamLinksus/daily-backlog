/** D-92: the old database is gone. Nothing changes before the owner's yes; then every task goes. */
import { expect, it, jest } from '@jest/globals';

import {
  MissingColumnError,
  NoAccessError,
  NotionBusyError,
  NotionDataError,
  NotionOfflineError,
  NotionUnavailableError,
  OldColumnError,
  OldDatabaseBackError,
  OldDatabaseGoneError,
  OldDatabaseRefusedError,
} from '../../../src/domain/errors';
import { changeDatabaseText, connectText, syncText } from '../../../src/domain/textSync';
import { connectMessage } from '../../../src/services/sync/connect';
import { connected, connection, marks, OTHER, rowsIn, trashAll } from './connectSetup';
import { answers, caught, change, KEPT, longDone, lose, waiting } from './oldSetup';
import type { Synced } from './syncSetup';

const notFound = () => new NoAccessError('/fake', 404, 'object_not_found');

const everything = async (s: Synced) => ({
  connection: await connection(s),
  tasks: await s.tasks(),
  queued: await s.queued(),
  rows: rowsIn(s, OTHER.id),
});

it.each([false, true])(
  'a gone database stops with the question and changes nothing (disconnected: %s)',
  async (off) => {
    const s = await waiting();
    if (off) await s.sync.disconnect();
    lose(s);
    const before = await everything(s);

    const error = await caught(change(s));

    expect(error).toBeInstanceOf(OldDatabaseGoneError);
    expect(error).toMatchObject({ deletions: 1 });
    expect(await everything(s)).toEqual(before);
  },
);

it.each([false, true])(
  'after the yes every task goes to the new database (disconnected: %s)',
  async (off) => {
    const s = await waiting();
    if (off) await s.sync.disconnect();
    lose(s);
    await caught(change(s));

    expect(await s.sync.choose(OTHER, { keepAll: true })).toEqual({ count: KEPT.length });

    expect(rowsIn(s, OTHER.id)).toEqual(KEPT);
    expect(await s.titles()).toEqual(KEPT);
    expect(await s.queued()).toEqual([]);
    const chat = [...s.notion.rows.values()].find(
      (row) => row.dataSourceId === OTHER.id && row.task.fields.title === 'Chat',
    );
    expect(chat?.task.fields).toMatchObject({
      source: 'Chat',
      plainLabels: true,
      doneLabel: 'Pun',
    });
  },
);

it('after the yes no old page is asked about or written, so nothing changes in Notion', async () => {
  const s = await waiting();
  await s.sync.disconnect();
  lose(s);
  const old = new Set([...s.notion.rows.keys()]);
  const asked = jest.spyOn(s.notion, 'getPage');
  const written = jest.spyOn(s.notion, 'updatePage');

  await change(s, true);

  const used = [...asked.mock.calls, ...written.mock.calls].map(([id]) => id);
  expect(used.filter((id) => old.has(id))).toEqual([]);
});

it('old done tasks leave the phone only once they are in the new database', async () => {
  const s = await waiting();
  lose(s);
  await change(s, true);

  s.later(2 * 60_000);
  await s.sync.syncNow('manual');

  expect(rowsIn(s, OTHER.id)).toEqual(KEPT);
  expect(await s.titles()).toEqual(KEPT.filter((title) => !title.startsWith('Old done')));
});

it('with nothing waiting a gone database asks too, and keeps an old done task', async () => {
  const { s, tasks } = await connected('Old done');
  await longDone(s, tasks[0]?.id ?? '');
  lose(s);

  await expect(change(s)).rejects.toThrow(OldDatabaseGoneError);
  await change(s, true);

  expect(rowsIn(s, OTHER.id)).toEqual(['Old done']);
});

it('the yes clears both marks of the open question', async () => {
  const { s } = await connected('One', 'Two');
  trashAll(s);
  await s.sync.syncNow('open');
  lose(s);

  await change(s, true);

  expect(await marks(s)).toEqual([null, null]);
  expect(rowsIn(s, OTHER.id)).toEqual(['One', 'Two']);
});

it('a yes for a database that can be read again changes nothing', async () => {
  const s = await waiting();
  const before = await everything(s);

  const error = await caught(change(s, true));

  expect(error).toBeInstanceOf(OldDatabaseBackError);
  expect(connectMessage('choose', error)).toBe(connectText.failed);
  expect(await everything(s)).toEqual(before);
});

it.each([
  ['401', () => new NoAccessError('/fake', 401, 'unauthorized'), OldDatabaseRefusedError],
  ['403', () => new NoAccessError('/fake', 403, 'restricted_resource'), OldDatabaseRefusedError],
  ['a 404 without its code', () => new NoAccessError('/fake', 404), OldDatabaseRefusedError],
  ['offline', () => new NotionOfflineError('/fake'), NotionOfflineError],
  ['429', () => new NotionBusyError('/fake', 0, 429), NotionBusyError],
  ['5xx', () => new NotionUnavailableError('/fake', 503), NotionUnavailableError],
])('%s from the stored key is not gone: nothing changes, also after a yes', async (_, is, type) => {
  const s = await waiting();
  answers(s, is, notFound);
  const before = await everything(s);

  for (const keepAll of [false, true]) {
    expect(await caught(change(s, keepAll))).toBeInstanceOf(type);
  }

  expect(await everything(s)).toEqual(before);
});

it.each([
  [new OldDatabaseRefusedError('/fake', 401), syncText.noAccess],
  [new OldColumnError('Day'), connectText.oldMissingColumn('Day')],
])('%s is said in plain words', (error, words) => {
  expect(connectMessage('choose', error)).toBe(words);
});

it.each(['chosen', 'stored'])(
  'a renamed column in the old database is named, seen by the %s key',
  async (key) => {
    const s = await waiting();
    const column = () => new MissingColumnError('Day');
    answers(s, column, key === 'chosen' ? column : notFound);
    const before = await everything(s);

    const error = await caught(change(s, true));

    expect(error).toBeInstanceOf(OldColumnError);
    expect(error).toMatchObject({ column: 'Day' });
    expect(await everything(s)).toEqual(before);
  },
);

it('an incomplete read of the old database changes nothing', async () => {
  const { s } = await connected('One', 'Two');
  s.notion.incomplete = true;
  const before = await everything(s);

  const error = await caught(change(s));

  expect(error).toBeInstanceOf(NotionDataError);
  expect(connectMessage('choose', error)).toBe(connectText.failed);
  expect(await everything(s)).toEqual(before);
});

it('the question says that the tasks are kept and sent, and what is dropped', () => {
  const { oldGoneBody } = changeDatabaseText;
  expect(oldGoneBody(0)).not.toContain('not sent yet');
  expect(oldGoneBody(1)).toContain('1 deletion not sent yet is dropped');
  expect(oldGoneBody(2)).toContain('2 deletions not sent yet are dropped');
  expect(oldGoneBody(0)).toContain('are kept and sent to the new database');
});
