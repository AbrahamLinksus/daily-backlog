/** Every row of LLD §5.3 D for the send part, and what it sends. */
import { expect, it } from '@jest/globals';

import type { Failure } from '../../fakes/FakeNotion';
import { addTask, during, liveTitles } from './pushSetup';
import { MINUTE, syncFixture, type Synced } from './syncSetup';

const setup = syncFixture();
const SECOND = '00000000-0000-4000-8000-0000000000aa';

/** A pulled task with an unsent rename, and a failure for its update. */
async function failing(failure: (s: Synced) => void) {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, { title: 'New' });
  during(s, 'updatePage', false, async () => failure(s));
  return { s, task };
}

const fail = (kind: Failure) => (s: Synced) => s.notion.fail(kind);

/** The columns of every create and update. */
function sentTo(s: Synced) {
  const sent: unknown[] = [];
  const create = s.notion.createPage.bind(s.notion);
  const update = s.notion.updatePage.bind(s.notion);
  s.notion.createPage = async (ds, fields) => {
    sent.push(['create', Object.keys(fields).sort()]);
    return create(ds, fields);
  };
  s.notion.updatePage = async (id, fields, inTrash) => {
    sent.push(['update', fields, inTrash]);
    return update(id, fields, inTrash);
  };
  return sent;
}

it('429: stops, leaves the change ready and shows the time', async () => {
  const { s } = await failing((x) => x.notion.busy(30));

  expect(await s.sync.syncNow('change')).toEqual({
    kind: 'busy',
    until: s.notion.nowMs + 30_000,
  });
  expect(await s.queued()).toMatchObject([{ state: 'ready', attempts: 1 }]);
});

it.each(['server_error', 'timeout', 'bad_answer'] as const)(
  '%s on an update: leaves it queued and sends the others',
  async (kind) => {
    const { s } = await failing(fail(kind));
    await addTask(s, { title: 'Other' }, SECOND);

    await s.sync.syncNow('change');

    expect(await s.queued()).toMatchObject([{ op: 'update', state: 'ready' }]);
    expect(liveTitles(s).sort()).toEqual(['Old', 'Other']);
    await s.sync.syncNow('change');
    expect(liveTitles(s).sort()).toEqual(['New', 'Other']);
  },
);

it.each(['server_error', 'timeout', 'bad_answer', 'offline'] as const)(
  '%s on a create: uncertain, and looked for before it is sent again',
  async (kind) => {
    const s = await setup();
    await addTask(s, { title: 'Milk' });
    during(s, 'createPage', false, async () => s.notion.fail(kind));
    await s.sync.syncNow('change');
    expect(await s.queued()).toMatchObject([{ op: 'create', state: 'uncertain' }]);
    // A search right after a create may not find it yet.
    s.later(MINUTE + 1);
    s.notion.calls.length = 0;

    await s.sync.syncNow('open');

    expect(s.notion.calls.indexOf('findCreated')).toBeLessThan(
      s.notion.calls.indexOf('createPage'),
    );
    expect(liveTitles(s)).toEqual(['Milk']);
  },
);

it('a create that was looked for in vain offline stays uncertain', async () => {
  const s = await setup();
  await addTask(s, { title: 'Milk' });
  s.notion.loseNextCreate();
  await s.sync.syncNow('change');
  s.notion.fail('offline');

  await s.sync.syncNow('change');

  expect(await s.queued()).toMatchObject([{ state: 'uncertain' }]);
});

it('a found page that another task holds is not linked twice', async () => {
  const s = await setup();
  const held = await s.pulled({ title: 'Milk', source: 'App' });
  await addTask(s, { title: 'Milk' });
  during(s, 'createPage', false, async () => s.notion.fail('timeout'));
  await s.sync.syncNow('change');

  s.later(MINUTE + 1);
  await s.sync.syncNow('change');

  expect(liveTitles(s)).toEqual(['Milk', 'Milk']);
  const pages = (await s.tasks()).map((t) => t.notionPageId);
  expect(new Set(pages).size).toBe(2);
  expect(pages).toContain(held.notionPageId);
});

it('400: marks the change failed, goes on, and tries it again on Sync now only', async () => {
  const { s } = await failing(fail('bad_request'));
  await addTask(s, { title: 'Other' }, SECOND);

  await s.sync.syncNow('change');

  expect(await s.queued()).toMatchObject([{ state: 'failed', error: 'validation_error' }]);
  expect(liveTitles(s).sort()).toEqual(['Old', 'Other']);
  s.notion.calls.length = 0;
  await s.sync.syncNow('change');
  expect(s.notion.calls).not.toContain('updatePage');
  await s.sync.syncNow('manual');
  expect(await s.queued()).toEqual([]);
});

it('a failed change is tried again after an edit', async () => {
  const { s, task } = await failing(fail('bad_request'));
  await s.sync.syncNow('change');

  await s.edit(task.id, { title: 'Newest' });
  await s.sync.syncNow('change');

  expect(liveTitles(s)).toEqual(['Newest']);
});

it('400 with a renamed column: names it and keeps the change', async () => {
  const { s } = await failing((x) => x.notion.renameColumn('Done on', 'Finished'));

  expect(await s.sync.syncNow('change')).toEqual({ kind: 'missing_column', name: 'Done on' });
  expect(await s.queued()).toMatchObject([{ state: 'ready' }]);
});

it('a page that lacks the columns pauses the sending', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, { title: 'New' });
  s.notion.renameColumn('Done on', 'Finished');

  expect(await s.sync.syncNow('change')).toEqual({ kind: 'missing_column', name: 'Done on' });
  expect(await s.queued()).toHaveLength(1);
  expect(s.notion.calls).not.toContain('updatePage');
});

it.each(['wrong_key', 'no_access'] as const)('%s: no access, nothing is lost', async (kind) => {
  const { s } = await failing(fail(kind));

  expect(await s.sync.syncNow('change')).toEqual({ kind: 'no_access' });
  expect(await s.queued()).toMatchObject([{ state: 'ready' }]);
  expect(await s.titles()).toEqual(['New']);
});

it('a create refused for the key is not uncertain', async () => {
  const s = await setup();
  await addTask(s);
  during(s, 'createPage', false, async () => s.notion.fail('wrong_key'));

  await s.sync.syncNow('change');

  expect(await s.queued()).toMatchObject([{ state: 'ready' }]);
});

it('creates without the columns the app never sends', async () => {
  const s = await setup();
  await addTask(s);
  const sent = sentTo(s);

  await s.sync.syncNow('change');

  const columns = ['day', 'deadline', 'done', 'doneOn', 'notes', 'source', 'title'];
  expect(sent).toEqual([['create', columns]]);
});

it('updates only the columns that differ from the agreed row', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old', notes: 'Kept' });
  await s.edit(task.id, { title: 'New' });
  const sent = sentTo(s);

  await s.sync.syncNow('change');

  expect(sent).toEqual([['update', { title: 'New' }, undefined]]);
});

it('sends nothing for a change that leaves the row as it was', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, {});

  await s.sync.syncNow('change');

  expect(s.notion.calls).not.toContain('updatePage');
  expect(await s.queued()).toEqual([]);
});

it('reads the page before an update and lets a later Notion edit win', async () => {
  const s = await setup();
  await s.sync.syncNow('open');
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, { title: 'Mine' });
  s.later(2 * MINUTE);
  await s.inNotion(task.notionPageId, { title: 'Theirs' });
  s.notion.calls.length = 0;

  await s.sync.syncNow('change');

  expect(s.notion.calls.slice(0, 1)).toEqual(['getPage']);
  expect(s.notion.calls).not.toContain('updatePage');
  expect(await s.titles()).toEqual(['Theirs']);
  expect(await s.queued()).toEqual([]);
});

it('takes a pun approved while the update was on its way', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, { title: 'New' });
  during(s, 'updatePage', false, async () => {
    Object.assign(s.rowOf(task.notionPageId).task.fields, { doneLabel: 'Pun' });
  });

  await s.sync.syncNow('change');
  await s.sync.syncNow('open');

  expect((await s.get(task.id))?.labels.done).toBe('Pun');
});

it.each([
  ['in the trash', { inTrash: true }],
  ['in another database', { dataSourceId: 'elsewhere' }],
])('leaves a change whose page is %s to the next read', async (_name, patch) => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, { title: 'New' });
  Object.assign(s.rowOf(task.notionPageId), patch);
  await s.store.mutate((tx) => tx.setSetting('sync', { kind: 'ok', at: s.clock.value.ms }));

  await s.sync.syncNow('change');

  expect(s.notion.calls.slice(-1)).toEqual(['getPage']);
  expect(await s.queued()).toHaveLength(1);
  expect(await s.titles()).toEqual(['New']);
});

it.each([
  ['is gone', { gone: true }],
  ['is in the trash', { inTrash: true }],
  ['moved to another database', { dataSourceId: 'elsewhere' }],
])('drops a trash whose page %s without writing', async (_name, patch) => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, {}, { op: 'trash' });
  if ('gone' in patch) s.notion.rows.delete(task.notionPageId ?? '');
  else Object.assign(s.rowOf(task.notionPageId), patch);

  await s.sync.syncNow('change');

  expect(s.notion.calls).not.toContain('updatePage');
  expect(await s.queued()).toEqual([]);
});

it('leaves a change whose page answers 404 queued', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, { title: 'New' });
  s.notion.rows.delete(task.notionPageId ?? '');

  await s.sync.syncNow('change');

  expect(s.notion.calls).not.toContain('updatePage');
  expect(await s.queued()).toHaveLength(1);
  expect(await s.titles()).toEqual(['New']);
});

it('a change sync reads again after more than a minute', async () => {
  const s = await setup();
  await s.sync.syncNow('open');
  s.notion.calls.length = 0;
  s.later(MINUTE + 1);

  await s.sync.syncNow('change');

  expect(s.notion.calls).toEqual(['queryRange']);
});
