/** D-88: nothing is removed until the empty-Notion question is answered, after Keep until Sync now. */
import { expect, it } from '@jest/globals';

import { SyncService } from '../../../src/services/sync/syncService';
import { addTask, liveTitles } from './pushSetup';
import { MINUTE, syncFixture, type Synced } from './syncSetup';

const setup = syncFixture();
const trashAll = (s: Synced) => s.notion.rows.forEach((row) => (row.inTrash = true));
const bringBack = (s: Synced, page: string | null) =>
  Object.assign(s.rowOf(page), { inTrash: false });

async function emptied(...titles: string[]) {
  const s = await setup();
  const tasks = [];
  for (const title of titles) tasks.push(await s.pulled({ title }));
  s.later(2 * MINUTE);
  trashAll(s);
  return { s, pages: tasks.map((t) => t.notionPageId), ids: tasks.map((t) => t.id) };
}

async function asked(...titles: string[]) {
  const made = await emptied(...titles);
  await made.s.sync.syncNow('open');
  return made;
}

async function kept() {
  const made = await asked('One', 'Two');
  await made.s.sync.answerEmpty(false, await made.s.asked());
  made.s.later(2 * MINUTE);
  return made;
}

it('asks before a task added after Notion was emptied is sent', async () => {
  const { s } = await emptied('One', 'Two');
  await addTask(s, { title: 'New' });

  expect(await s.sync.syncNow('change')).toEqual({ kind: 'ask_empty', count: 2 });

  expect(s.notion.calls).not.toContain('createPage');
  expect(await s.titles()).toEqual(['New', 'One', 'Two']);
});

it('counts a read without any known page as empty, whatever new pages are in it', async () => {
  const { s } = await emptied('One', 'Two');
  s.notion.seed({ title: 'By chat' });

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'ask_empty', count: 2 });

  expect(await s.titles()).toEqual(['One', 'Two']);
});

it('takes one known task missing among new pages as an ordinary deletion', async () => {
  const { s } = await emptied('One');
  s.notion.seed({ title: 'By chat' });

  expect(await s.sync.syncNow('open')).toMatchObject({ kind: 'ok' });

  expect(await s.titles()).toEqual(['By chat']);
});

it('keeps the question over a failed sync and a restart, and removes nothing', async () => {
  const { s, pages } = await asked('One', 'Two');
  s.notion.fail('offline');
  await s.sync.syncNow('open');
  bringBack(s, pages[0] ?? null);

  const state = await new SyncService(s.deps).syncNow('open');

  expect(state).toMatchObject({ kind: 'ask_empty' });
  expect(await s.titles()).toEqual(['One', 'Two']);
  expect(s.notion.calls).not.toContain('getPage');
});

it('holds ordinary changes by the stored question, also when another state replaced it', async () => {
  const { s, ids, pages } = await asked('One', 'Two');
  bringBack(s, pages[0] ?? null);
  s.notion.fail('offline');
  await s.sync.syncNow('open');
  await s.edit(ids[0] ?? '', { title: 'Edited' });
  s.notion.calls.length = 0;

  await s.sync.syncNow('change');

  expect(s.notion.calls).not.toContain('updatePage');
  expect(await s.queued()).toHaveLength(1);
});

it('can be answered after another state replaced it', async () => {
  const { s } = await asked('One', 'Two');
  s.notion.fail('offline');
  await s.sync.syncNow('open');

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual([]);
});

it('after Keep removes nothing when pages come back', async () => {
  const { s, pages } = await kept();
  bringBack(s, pages[0] ?? null);

  await s.sync.syncNow('open');
  await s.sync.syncNow('background');

  expect(await s.titles()).toEqual(['One', 'Two']);
});

it('after Keep, Sync now asks about what is still gone once a known page is back', async () => {
  const { s, pages } = await kept();
  bringBack(s, pages[0] ?? null);

  expect(await s.sync.syncNow('manual')).toEqual({ kind: 'ask_empty', count: 1 });

  expect(await s.titles()).toEqual(['One', 'Two']);
});

it('after Keep sends new tasks, and Sync now still counts them as new and asks', async () => {
  const { s } = await kept();
  await addTask(s, { title: 'New' });
  await s.sync.syncNow('change');
  expect(liveTitles(s)).toEqual(['New']);

  expect(await s.sync.syncNow('manual')).toEqual({ kind: 'ask_empty', count: 2 });

  expect(await s.titles()).toEqual(['New', 'One', 'Two']);
});

it('Remove takes the counted tasks and takes in what Notion has instead', async () => {
  const { s } = await emptied('One', 'Two');
  s.notion.seed({ title: 'By chat' });
  expect(await s.sync.syncNow('open')).toMatchObject({ kind: 'ask_empty' });

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(['By chat']);
});

it('after Remove the sync removes and sends as before', async () => {
  const { s } = await asked('One', 'Two');
  await s.sync.answerEmpty(true, await s.asked());
  await addTask(s, { title: 'New' });

  await s.sync.syncNow('change');

  expect(liveTitles(s)).toEqual(['New']);
  expect(await s.queued()).toEqual([]);
});

it('a task is not created while the read of this sync failed and tasks are at risk', async () => {
  const { s } = await emptied('One', 'Two');
  await addTask(s, { title: 'New' });
  s.notion.fail('server_error');

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'read_failed' });

  expect(s.notion.calls).not.toContain('createPage');
  expect(await s.queued()).toHaveLength(1);
});

it('after Remove the next change is sent without another read', async () => {
  const { s } = await emptied('One', 'Two');
  s.notion.seed({ title: 'By chat' });
  await s.sync.syncNow('open');
  await s.sync.answerEmpty(true, await s.asked());
  const [left] = await s.tasks();
  await s.edit(left?.id ?? '', { title: 'Edited' });

  await s.sync.syncNow('change');

  expect(liveTitles(s)).toEqual(['Edited']);
});
