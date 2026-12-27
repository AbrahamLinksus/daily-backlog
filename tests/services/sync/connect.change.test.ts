/** Changing to another database (LLD §5.5): nothing is lost that the old one does not hold. */
import { expect, it, jest } from '@jest/globals';

import {
  MissingColumnError,
  NoAccessError,
  NotionOfflineError,
  UnsentChangesError,
} from '../../../src/domain/errors';
import { dayOf } from '../../../src/domain/dates';
import { changeDatabaseText } from '../../../src/domain/textSync';
import { connectMessage } from '../../../src/services/sync/connect';
import { SyncService } from '../../../src/services/sync/syncService';
import { task } from '../../adapters/sqlite/fixtures';
import { action, TASK_ID } from '../../fakes/fakeNative';
import {
  BACKLOG,
  connected,
  connection,
  connectTo,
  marks,
  OTHER,
  rowsIn,
  trashAll,
} from './connectSetup';
import { during } from './pushSetup';
import type { Synced } from './syncSetup';

/** The old database cannot be read at all. */
function lose(s: Synced) {
  s.notion.sources.delete(BACKLOG.id);
}

async function change(s: Synced) {
  await s.sync.connect('test-key');
  return s.sync.choose(OTHER);
}

it.each([false, true])('unsent changes refuse the change (disconnected: %s)', async (off) => {
  const { s, tasks } = await connected('One');
  if (off) await s.sync.disconnect();
  await s.edit(tasks[0]?.id ?? '', { title: 'Edited' });
  const before = await connection(s);

  const error = await change(s).catch((caught: unknown) => caught);

  expect(error).toBeInstanceOf(UnsentChangesError);
  const words = off ? changeDatabaseText.unsentDisconnected : changeDatabaseText.unsent;
  expect(connectMessage('choose', error)).toBe(words(1));
  expect(await connection(s)).toEqual(before);
  expect(await s.titles()).toEqual(['Edited']);
});

it('the change replaces the local copy and uses no old page id', async () => {
  const { s, tasks } = await connected('Old one', 'Old two');
  s.notion.seed({ title: 'New' }, OTHER.id);
  const asked = jest.spyOn(s.notion, 'getPage');
  const written = jest.spyOn(s.notion, 'updatePage');

  expect(await change(s)).toEqual({ count: 1 });

  expect(await s.titles()).toEqual(['New']);
  expect(rowsIn(s, BACKLOG.id)).toEqual(['Old one', 'Old two']);
  expect(rowsIn(s, OTHER.id)).toEqual(['New']);
  const old = tasks.map((one) => one.notionPageId);
  for (const [id] of [...asked.mock.calls, ...written.mock.calls]) expect(old).not.toContain(id);
});

it('the change clears the open question and keeps its tasks', async () => {
  const { s } = await connected('One', 'Two');
  trashAll(s);
  await s.sync.syncNow('open');

  await change(s);

  expect(await marks(s)).toEqual([null, null]);
  expect(await s.titles()).toEqual(['One', 'Two']);
  expect(rowsIn(s, OTHER.id)).toEqual(['One', 'Two']);
  await s.sync.syncNow('manual');
  expect(await s.titles()).toEqual(['One', 'Two']);
  expect(await s.queued()).toEqual([]);
});

it('both marks are cleared with the database, before any sync of the new one', async () => {
  const { s } = await connected('One', 'Two');
  trashAll(s);
  await s.sync.syncNow('open');
  await s.sync.connect('test-key');
  jest.spyOn(s.notion, 'queryRange').mockImplementation(async (ds) => {
    if (ds === BACKLOG.id) return { rows: [], complete: true };
    throw new NotionOfflineError('/fake');
  });

  await s.sync.choose(OTHER);

  expect(await marks(s)).toEqual([null, null]);
});

it('the change clears Keep and keeps the kept tasks', async () => {
  const { s } = await connected('One', 'Two');
  trashAll(s);
  await s.sync.syncNow('open');
  await s.sync.answerEmpty(false);

  await change(s);

  expect(await marks(s)).toEqual([null, null]);
  expect(rowsIn(s, OTHER.id)).toEqual(['One', 'Two']);
});

it('an old database emptied but not yet read loses nothing', async () => {
  const { s } = await connected('One', 'Two');
  trashAll(s);
  const old = (await s.tasks()).map((one) => one.notionPageId);
  const asked = jest.spyOn(s.notion, 'getPage');
  const written = jest.spyOn(s.notion, 'updatePage');

  await change(s);

  expect(await s.titles()).toEqual(['One', 'Two']);
  expect(rowsIn(s, OTHER.id)).toEqual(['One', 'Two']);
  for (const [id] of [...asked.mock.calls, ...written.mock.calls]) expect(old).not.toContain(id);
});

it('an old database that is gone loses nothing, and puns and source go along', async () => {
  const { s } = await connected();
  await s.pulled({ title: 'Private', source: 'Chat', plainLabels: true, doneLabel: 'Pun' });
  lose(s);

  await change(s);

  const [row] = [...s.notion.rows.values()].filter((one) => one.dataSourceId === OTHER.id);
  expect(row?.task.fields).toMatchObject({ source: 'Chat', plainLabels: true, doneLabel: 'Pun' });
  expect(await s.tasks()).toMatchObject([{ plainLabels: true, source: 'Chat' }]);
});

it('a new key that cannot see the old database: the stored one still reads it', async () => {
  const { s } = await connected('One');
  const newKey = Object.create(s.notion) as typeof s.notion;
  newKey.queryRange = async (ds, ...rest) => {
    if (ds === BACKLOG.id) throw new NoAccessError('/fake', 404, 'object_not_found');
    return s.notion.queryRange(ds, ...rest);
  };
  s.deps.notionFor = () => newKey;

  await change(s);

  expect(await s.titles()).toEqual([]);
  expect(rowsIn(s, OTHER.id)).toEqual([]);
});

it('offline while the old database is read changes nothing', async () => {
  const { s } = await connected('One');
  await s.sync.connect('test-key');
  jest.spyOn(s.notion, 'queryRange').mockRejectedValue(new NotionOfflineError('/fake'));
  const before = await connection(s);

  await expect(s.sync.choose(OTHER)).rejects.toThrow(NotionOfflineError);

  expect(await connection(s)).toEqual(before);
  expect(await s.titles()).toEqual(['One']);
});

it('a tick from the widget not yet applied counts as unsent', async () => {
  const { s, tasks } = await connected('One');
  const at = s.clock.value.ms;
  s.native.pending = [action({ taskId: tasks[0]?.id ?? '', at })];

  await expect(change(s)).rejects.toThrow(UnsentChangesError);

  expect(await s.tasks()).toMatchObject([{ done: true }]);
});

it('a task made while the old database is read refuses the change', async () => {
  const { s } = await connected('One');
  await s.sync.connect('test-key');
  const read = s.notion.queryRange.bind(s.notion);
  s.notion.queryRange = async (...args) => {
    s.notion.queryRange = read;
    await s.store.mutate(async (tx) => {
      await tx.put(task({ id: TASK_ID, title: 'Meanwhile' }));
      await tx.enqueue(TASK_ID, 'create', s.clock.value.ms);
    });
    return read(...args);
  };

  await expect(s.sync.choose(OTHER)).rejects.toThrow(UnsentChangesError);

  expect(await s.titles()).toEqual(['Meanwhile', 'One']);
  expect(await s.store.setting('dataSourceId')).toBe(BACKLOG.id);
});

it('a done task past the range is not sent to the new database', async () => {
  const { s, tasks } = await connected('Old');
  await s.inNotion(tasks[0]?.notionPageId ?? '', { done: true, doneOn: '2026-01-01' });
  const id = tasks[0]?.id ?? '';
  await s.store.mutate(async (tx) => {
    const held = await tx.get(id);
    if (held) await tx.put({ ...held, done: true, doneOn: dayOf(2026, 1, 1) });
  });

  await change(s);

  expect(rowsIn(s, OTHER.id)).toEqual([]);
  expect(await s.tasks()).toEqual([]);
});

it('a sync that reads the old database during the change merges nothing from it', async () => {
  const { s } = await connected('Old');
  s.notion.seed({ title: 'Late in old' });
  await s.sync.connect('test-key');
  const read = s.notion.queryRange.bind(s.notion);
  let chosen: Promise<unknown> = Promise.resolve();
  s.notion.queryRange = async (...args) => {
    s.notion.queryRange = read;
    const rows = await read(...args);
    chosen = s.sync.choose(OTHER);
    while ((await s.store.setting('dataSourceId')) !== OTHER.id) await Promise.resolve();
    return rows;
  };

  await s.sync.syncNow('open');
  await chosen;

  expect(await s.titles()).toEqual([]);
});

it('a change during a sync that has not taken its lease: the new database is read', async () => {
  const { s } = await connected('Old');
  s.notion.seed({ title: 'New' }, OTHER.id);
  const drain = s.drain.drain.bind(s.drain);
  const other = new SyncService(s.deps);
  s.drain.drain = async () => {
    s.drain.drain = drain;
    await connectTo({ ...s, sync: other }, OTHER);
    return drain();
  };

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['New']);
});

it('a send that was on its way to the old database refuses the change', async () => {
  const { s, tasks } = await connected('One');
  await s.edit(tasks[0]?.id ?? '', { title: 'Edited' });
  await s.sync.connect('test-key');
  let refused: unknown;
  during(s, 'updatePage', false, async () => {
    refused = await s.sync.choose(OTHER).catch((caught: unknown) => caught);
  });

  await s.sync.syncNow('open');

  expect(refused).toBeInstanceOf(UnsentChangesError);
  expect(rowsIn(s, BACKLOG.id)).toEqual(['Edited']);
});

it('an old database with a renamed column does not hold the change back', async () => {
  const { s } = await connected('One');
  const read = s.notion.queryRange.bind(s.notion);
  s.notion.queryRange = async (ds, ...rest) => {
    if (ds === BACKLOG.id) throw new MissingColumnError('Day');
    return read(ds, ...rest);
  };

  await change(s);

  expect(rowsIn(s, OTHER.id)).toEqual(['One']);
});
