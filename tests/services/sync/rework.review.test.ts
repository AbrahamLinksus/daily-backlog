/** The findings R1 to R4 and m1 to m4 of the T-48 review. */
import { expect, it } from '@jest/globals';

import { NotionBusyError, NotionUnavailableError } from '../../../src/domain/errors';
import { SyncService } from '../../../src/services/sync/syncService';
import { addTask, during, live, liveTitles } from './pushSetup';
import { MINUTE, syncFixture, type Synced } from './syncSetup';

const setup = syncFixture();

const count = (s: Synced, call: string) => s.notion.calls.filter((c) => c === call).length;

async function renamed(title = 'New') {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, { title });
  return { s, task, page: task.notionPageId ?? '' };
}

/** A restored task with a title of its own, so that there is something to send. */
async function restored() {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam', source: 'Chat' });
  s.later(2 * MINUTE);
  await s.edit(task.id, { title: 'Call Sam back' }, { full: true });
  return { s, task, page: task.notionPageId ?? '' };
}

const move = (s: Synced, page: string) =>
  Object.assign(s.rowOf(page), { dataSourceId: 'elsewhere' });
const newPages = (s: Synced, old: string) => live(s).filter((row) => row.task.pageId !== old);

// R1: a column the create does not send is missing.
it('R1 a create that Notion saved but whose answer cannot be read is not sent again', async () => {
  const s = await setup();
  await addTask(s, { title: 'Milk' });
  during(s, 'createPage', false, async () => s.notion.renameColumn('Pick label', 'Picks'));

  await s.sync.syncNow('change');
  await s.sync.syncNow('change');
  s.notion.renameColumn('Picks', 'Pick label');
  s.later(2 * MINUTE);
  await s.sync.syncNow('change');

  expect(liveTitles(s)).toEqual(['Milk']);
  expect(await s.titles()).toEqual(['Milk']);
});

it('R1 while a column is missing, a change checks the columns before it sends', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await s.edit(task.id, {}, { op: 'trash' });
  s.notion.renameColumn('Pick label', 'Picks');
  await s.store.mutate((tx) =>
    tx.setSetting('sync', { kind: 'missing_column', name: 'Pick label' }),
  );

  await s.sync.syncNow('change');

  expect(s.notion.calls).not.toContain('updatePage');
  expect(await s.queued()).toHaveLength(1);
});

// R2: the database is not shared.
it('R2 deletes are kept while the database is not shared, and sent once it is', async () => {
  const s = await setup();
  const one = await s.pulled({ title: 'One' });
  const two = await s.pulled({ title: 'Two' });
  await s.edit(one.id, {}, { op: 'trash' });
  await s.edit(two.id, {}, { op: 'trash' });
  s.notion.unshared = true;

  expect(await s.sync.syncNow('change')).toEqual({ kind: 'no_access' });
  expect(await s.queued()).toHaveLength(2);
  s.notion.unshared = false;
  await s.sync.syncNow('open');

  expect(liveTitles(s)).toEqual([]);
  expect(await s.titles()).toEqual([]);
});

it('R2 a restore loses neither its page nor makes one when sharing stops mid-sync', async () => {
  const { s, task, page } = await restored();
  const real = s.notion.getPage.bind(s.notion);
  s.notion.getPage = async (id) => {
    s.notion.unshared = true;
    return real(id);
  };

  expect(await s.sync.syncNow('change')).toEqual({ kind: 'no_access' });
  expect((await s.get(task.id))?.notionPageId).toBe(page);
  s.notion.getPage = real;
  s.notion.unshared = false;
  await s.sync.syncNow('open');

  expect(liveTitles(s)).toEqual(['Call Sam back']);
});

// R3: Notion is edited between the read of the page and our update.
it.each([
  ['Done', { done: true, doneOn: '2026-12-24' }, { done: true }],
  ['Day', { day: '2026-12-28' }, { day: '2026-12-28' }],
])('R3 %s set in Notion just before our update reaches the phone', async (_n, there, here) => {
  const { s, task, page } = await renamed();
  during(s, 'updatePage', false, async () => {
    Object.assign(s.rowOf(page).task.fields, there);
  });

  await s.sync.syncNow('change');
  await s.sync.syncNow('open');
  expect(await s.get(task.id)).toMatchObject({ title: 'New', ...here });
  await s.edit(task.id, { title: 'Newer' });
  await s.sync.syncNow('change');

  expect(s.rowOf(page).task.fields).toMatchObject({ title: 'Newer', ...there });
});

// R4: the clock skew moves by under a second between two answers.
it('R4 a restored create keeps its source when the measured skew drops by 500 ms', async () => {
  const { s, page } = await restored();
  s.notion.rows.delete(page);
  s.later(2 * MINUTE);
  const read = s.notion.getPage.bind(s.notion);
  s.notion.getPage = async (id) => {
    if (s.notion.calls.includes('createPage')) s.notion.skew = -500;
    return read(id);
  };

  await s.sync.syncNow('open');

  expect(newPages(s, page).map((row) => row.task.fields.source)).toEqual(['Chat']);
});

// m1: killed during an update while an edit arrived.
it('m1 an edit made during an update that is killed wins over that update', async () => {
  const { s, task, page } = await renamed('First');
  let reached = (): void => {};
  const hung = new Promise<void>((resolve) => (reached = resolve));
  const real = s.notion.updatePage.bind(s.notion);
  s.notion.updatePage = async (...args) => {
    s.notion.updatePage = real;
    await s.edit(task.id, { title: 'Second' });
    s.later(MINUTE);
    await real(...args);
    reached();
    return new Promise<never>(() => {});
  };
  void s.sync.syncNow('change');
  await hung;
  s.later(5 * MINUTE);

  await new SyncService(s.deps).syncNow('open');

  expect(await s.titles()).toEqual(['Second']);
  expect(s.rowOf(page).task.fields.title).toBe('Second');
});

// m2: a delete during a send that Notion stamps a minute later.
it('m2 a task deleted during its create stays deleted when the trash fails once', async () => {
  const s = await setup();
  const id = await addTask(s, { title: 'Milk' });
  during(s, 'createPage', false, async () => {
    await s.edit(id, {}, { op: 'trash' });
    s.later(MINUTE);
    const read = s.notion.getPage.bind(s.notion);
    s.notion.getPage = async () => {
      s.notion.getPage = read;
      s.notion.fail('offline');
      return read('none');
    };
  });

  await s.sync.syncNow('change');
  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual([]);
  expect(liveTitles(s)).toEqual([]);
});

// m3: the same file is restored again while the new page is unconfirmed.
it('m3 a second restore makes no second new page', async () => {
  const { s, task, page } = await restored();
  move(s, page);
  s.notion.loseNextCreate();
  await s.sync.syncNow('open');
  await s.store.mutate(async (tx) => {
    const held = await tx.get(task.id);
    if (!held) throw new Error('no task');
    await tx.put({ ...held, notionPageId: page });
    await tx.enqueue(task.id, 'update', s.clock.value.ms, true);
  });
  expect((await s.get(task.id))?.notionPageId).toBeNull();
  s.later(2 * MINUTE);

  await s.sync.syncNow('open');

  expect(newPages(s, page)).toHaveLength(1);
  expect(await s.queued()).toEqual([]);
});

// m4: Notion does not answer.
it('m4 stops sending after two changes in a row that Notion did not answer', async () => {
  const s = await setup();
  const tasks = [];
  for (const title of ['One', 'Two', 'Three']) tasks.push(await s.pulled({ title }));
  for (const task of tasks) await s.edit(task.id, { title: `${task.title}!` });
  s.notion.calls.length = 0;
  s.notion.getPage = async () => {
    s.notion.calls.push('getPage');
    throw new NotionUnavailableError('/fake', null, 'timeout');
  };

  await s.sync.syncNow('change');

  expect(count(s, 'getPage')).toBe(2);
});

// m6: the first try was saved, the retry was told to wait.
it('m6 an edit survives an update that was saved and then answered 429', async () => {
  const { s, task } = await renamed('First');
  const real = s.notion.updatePage.bind(s.notion);
  s.notion.updatePage = async (...args) => {
    s.notion.updatePage = real;
    await s.edit(task.id, { title: 'Second' });
    s.later(MINUTE);
    await real(...args);
    throw new NotionBusyError('/fake', s.notion.nowMs, 429, 'rate_limited');
  };

  await s.sync.syncNow('change');
  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Second']);
  expect(liveTitles(s)).toEqual(['Second']);
});

// m7: the search may lag behind a create.
it('m7 sends a create again only once it has been missing for a minute', async () => {
  const s = await setup();
  await addTask(s, { title: 'Milk' });
  during(s, 'createPage', false, async () => s.notion.fail('timeout'));
  await s.sync.syncNow('change');

  await s.sync.syncNow('change');
  expect(count(s, 'createPage')).toBe(1);
  s.later(MINUTE + 1);
  await s.sync.syncNow('change');

  expect(count(s, 'createPage')).toBe(2);
  expect(liveTitles(s)).toEqual(['Milk']);
});
