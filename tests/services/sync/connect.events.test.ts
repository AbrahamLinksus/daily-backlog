/** Connect and disconnect with kills, repeats and a running sync in between. */
import { expect, it, jest } from '@jest/globals';

import { KeyVaultError, NoAccessError, NotionUnavailableError } from '../../../src/domain/errors';
import { SyncService } from '../../../src/services/sync/syncService';
import { BACKLOG, connected, connection, connectTo, fresh, marks, trashAll } from './connectSetup';
import { addTask, during, killedDuring, liveTitles } from './pushSetup';
import { MINUTE } from './syncSetup';

it('tasks made before connecting are sent once', async () => {
  const s = await fresh();
  await addTask(s, { title: 'Before' });

  expect(await connectTo(s)).toEqual({ count: 1 });
  await s.sync.syncNow('manual');

  expect(liveTitles(s)).toEqual(['Before']);
  expect(await s.queued()).toEqual([]);
});

it.each([true, false])(
  'killed during the first send (saved: %s), then connected again: sent once',
  async (saved) => {
    const s = await fresh();
    await addTask(s, { title: 'Before' });
    await s.sync.connect('test-key');
    // The first instance is left hanging in its create.
    await s.store.mutate(async (tx) => {
      await tx.setSetting('dataSourceId', BACKLOG.id);
      await tx.setSetting('sync', { kind: 'read_failed' });
    });
    const next = await killedDuring(s, 'createPage', saved);

    await next.connect('test-key');
    await next.choose(BACKLOG);
    s.later(2 * MINUTE);
    await next.syncNow('open');

    expect(liveTitles(s)).toEqual(['Before']);
    expect(await s.tasks()).toHaveLength(1);
  },
);

it('connecting done twice at once sends the task once', async () => {
  const s = await fresh();
  await addTask(s, { title: 'Before' });
  await s.sync.connect('test-key');

  await Promise.all([s.sync.choose(BACKLOG), s.sync.choose(BACKLOG)]);

  expect(liveTitles(s)).toEqual(['Before']);
  expect(await s.tasks()).toHaveLength(1);
});

it('connecting again while a sync sends does not send twice', async () => {
  const { s } = await connected();
  await addTask(s, { title: 'Before' });
  await s.sync.connect('test-key');
  let chosen: Promise<unknown> = Promise.resolve();
  during(s, 'createPage', false, async () => {
    chosen = s.sync.choose(BACKLOG);
  });

  await s.sync.syncNow('open');
  await chosen;

  expect(liveTitles(s)).toEqual(['Before']);
  expect(await s.queued()).toEqual([]);
});

it('disconnect removes the key and keeps the tasks and unsent changes', async () => {
  const { s, tasks } = await connected('One', 'Two');
  await s.edit(tasks[0]?.id ?? '', { title: 'One, edited' });

  await s.sync.disconnect();

  expect(await connection(s)).toMatchObject({ key: null, state: 'not_connected' });
  expect(await s.titles()).toEqual(['One, edited', 'Two']);
  expect(await s.queued()).toHaveLength(1);
  s.notion.calls.length = 0;
  expect(await s.sync.syncNow('manual')).toEqual({ kind: 'not_connected' });
  expect(s.notion.calls).toEqual([]);
});

it('disconnect ends a wait Notion asked for', async () => {
  const { s } = await connected();

  await s.sync.disconnect();

  expect(s.notion.calls).toContain('cancelWaits');
});

it('disconnect while the rows are read leaves nothing written back', async () => {
  const { s } = await connected('One');
  s.notion.seed({ title: 'Late' });
  const read = s.notion.queryRange.bind(s.notion);
  s.notion.queryRange = async (...args) => {
    s.notion.queryRange = read;
    const answer = await read(...args);
    await s.sync.disconnect();
    return answer;
  };

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'not_connected' });

  expect(await s.state()).toEqual({ kind: 'not_connected' });
  expect(await s.titles()).toEqual(['One']);
});

it.each([true, false])(
  'disconnect during a create (saved: %s), then the same database again: no second page',
  async (saved) => {
    const { s } = await connected('One');
    await addTask(s, { title: 'Mine' });
    during(s, 'createPage', saved, () => s.sync.disconnect());

    await s.sync.syncNow('open');
    expect(await s.state()).toEqual({ kind: 'not_connected' });

    s.later(2 * MINUTE);
    await connectTo(s);
    s.later(2 * MINUTE);
    await s.sync.syncNow('open');

    expect(liveTitles(s).sort()).toEqual(['Mine', 'One']);
    expect(await s.titles()).toEqual(['Mine', 'One']);
  },
);

it('the same database again with unsent changes sends them, without duplicates', async () => {
  const { s, tasks } = await connected('One');
  await s.sync.disconnect();
  await s.edit(tasks[0]?.id ?? '', { title: 'One, offline' });

  await connectTo(s);

  expect(liveTitles(s)).toEqual(['One, offline']);
  expect(await s.titles()).toEqual(['One, offline']);
});

it('the same database again keeps the open question', async () => {
  const { s } = await connected('One', 'Two');
  trashAll(s);
  await s.sync.syncNow('open');
  await s.sync.disconnect();

  await s.sync.answerEmpty(false, await s.asked());
  await s.sync.answerEmpty(true, await s.asked());
  expect(await s.titles()).toEqual(['One', 'Two']);
  expect(await s.state()).toEqual({ kind: 'not_connected' });
  await connectTo(s);

  // The stored number is that of the tasks the question is about.
  expect(await marks(s)).toEqual([2, null]);
  expect(await s.state()).toEqual({ kind: 'ask_empty', count: 2 });
});

it('a new key while the question is open leaves it open, also when the read fails', async () => {
  const { s } = await connected('One', 'Two');
  trashAll(s);
  await s.sync.syncNow('open');
  await s.sync.connect('test-key-2');
  jest.spyOn(s.notion, 'queryRange').mockRejectedValue(new NotionUnavailableError('/fake', 503));

  await s.sync.choose(BACKLOG);

  expect(await s.state()).toEqual({ kind: 'ask_empty', count: 2 });
});

it('a sync of another instance that waited through a disconnect asks Notion nothing', async () => {
  const { s } = await connected('One');
  const drain = s.drain.drain.bind(s.drain);
  const other = new SyncService(s.deps);
  s.drain.drain = async () => {
    s.drain.drain = drain;
    await other.disconnect();
    return drain();
  };
  s.notion.calls.length = 0;

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'not_connected' });

  expect(s.notion.calls).toEqual(['cancelWaits']);
});

it('disconnect tapped while a database is being saved: disconnected', async () => {
  const s = await fresh();
  await s.sync.connect('test-key');

  await Promise.all([s.sync.choose(BACKLOG), s.sync.disconnect()]);

  expect(await connection(s)).toMatchObject({ key: null, state: 'not_connected' });
});

it('disconnect with secure storage failing stays connected', async () => {
  const { s } = await connected('One');
  s.vault.broken = true;

  await expect(s.sync.disconnect()).rejects.toThrow(KeyVaultError);

  expect(await connection(s)).toMatchObject({ key: 'test-key', state: 'ok' });
});

it('choose ends a wait Notion asked for, a refused key does not', async () => {
  const { s } = await connected();
  await expect(s.sync.connect('wrong')).rejects.toThrow(NoAccessError);
  expect(s.notion.calls).not.toContain('cancelWaits');

  await connectTo(s);

  expect(s.notion.calls).toContain('cancelWaits');
});
