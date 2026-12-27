/** R8 and the other ways an emptied Notion could be hidden, as orders of events; m15 and m18. */
import { expect, it } from '@jest/globals';

import { NotionUnavailableError } from '../../../src/domain/errors';
import { SyncService } from '../../../src/services/sync/syncService';
import { addTask, during, live, liveTitles } from './pushSetup';
import { MINUTE, syncFixture, type Synced } from './syncSetup';

const setup = syncFixture();
const trashAll = (s: Synced) => s.notion.rows.forEach((row) => (row.inTrash = true));

async function linked(...titles: string[]) {
  const s = await setup();
  const tasks = [];
  for (const title of titles) tasks.push(await s.pulled({ title }));
  s.later(2 * MINUTE);
  return { s, tasks };
}

type App = (s: Synced) => SyncService;

/** The order of events once in one run of the app, and once with a restart before its end. */
function inBoth(name: string, run: (app: App) => Promise<void>) {
  it.each([
    ['', false],
    [', after a restart', true],
  ])(`${name}%s`, async (_name, restarts) => {
    await run((s) => (restarts ? new SyncService(s.deps) : s.sync));
  });
}

/** Notion emptied, a row added there by chat, then a read that does not get everything. */
async function emptiedThenIncomplete(...titles: string[]) {
  const made = await linked(...titles);
  trashAll(made.s);
  made.s.notion.seed({ title: 'By chat' });
  made.s.notion.incomplete = true;
  expect(await made.s.sync.syncNow('open')).toEqual({ kind: 'read_failed' });
  made.s.notion.incomplete = false;
  return made;
}

inBoth('R8 three known: a row by chat does not hide the emptied Notion', async (app) => {
  const { s } = await emptiedThenIncomplete('One', 'Two', 'Three');
  expect(await s.titles()).toEqual(['One', 'Three', 'Two']);

  expect(await app(s).syncNow('open')).toEqual({ kind: 'ask_empty', count: 3 });

  expect(await s.titles()).toEqual(['One', 'Three', 'Two']);
});

// One known page missing among other rows is an ordinary deletion (SPEC F-8).
inBoth('R8 one known: the row is taken in, and the task is deleted as ever', async (app) => {
  const { s } = await emptiedThenIncomplete('One');
  expect(await s.titles()).toEqual(['By chat', 'One']);

  expect(await app(s).syncNow('open')).toMatchObject({ kind: 'ok' });

  expect(await s.titles()).toEqual(['By chat']);
});

it('R8 an incomplete read with known pages among its rows is still merged', async () => {
  const { s, tasks } = await linked('One', 'Two');
  await s.inNotion(tasks[0]?.notionPageId ?? '', { title: 'One, renamed' });
  s.notion.seed({ title: 'By chat' });
  s.notion.incomplete = true;

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'read_failed' });

  expect(await s.titles()).toEqual(['By chat', 'One, renamed', 'Two']);
});

/** Question open for two tasks; two restored ones are sent, then Notion is emptied again. */
async function restoredThenEmptiedAgain() {
  const { s, tasks } = await linked('One', 'Two', 'Three', 'Four');
  trashAll(s);
  for (const task of tasks.slice(2)) await s.edit(task.id, {}, { full: true });
  expect(await s.sync.syncNow('open')).toEqual({ kind: 'ask_empty', count: 2 });
  expect(liveTitles(s).sort()).toEqual(['Four', 'Three']);
  trashAll(s);
  s.notion.seed({ title: 'By chat' });
  return s;
}

inBoth('Remove takes no rows in that would hide a second emptying', async (app) => {
  const s = await restoredThenEmptiedAgain();
  await s.sync.answerEmpty(true, await s.asked());
  expect(await s.titles()).toEqual(['Four', 'Three']);

  expect(await app(s).syncNow('open')).toEqual({ kind: 'ask_empty', count: 2 });

  expect(await s.titles()).toEqual(['Four', 'Three']);
});

/** A create that Notion saved after it was emptied, and whose answer was lost. */
async function lostCreateIntoEmptied() {
  const { s } = await linked('One', 'Two');
  await addTask(s, { title: 'Milk' });
  during(s, 'createPage', false, async () => trashAll(s));
  s.notion.loseNextCreate();
  await s.sync.syncNow('open');
  s.later(2 * MINUTE);
  return s;
}

inBoth('a lost create is not linked while this sync could not read', async (app) => {
  const s = await lostCreateIntoEmptied();
  s.notion.fail('server_error');
  expect(await s.sync.syncNow('open')).toEqual({ kind: 'read_failed' });
  expect(s.notion.calls).not.toContain('findCreated');

  expect(await app(s).syncNow('open')).toEqual({ kind: 'ask_empty', count: 2 });

  expect(await s.titles()).toEqual(['Milk', 'One', 'Two']);
});

inBoth('a restore made while the page is read makes no page without a read', async (app) => {
  const { s, tasks } = await linked('One', 'Two');
  const id = tasks[0]?.id ?? '';
  await s.edit(id, { title: 'One!' });
  const read = s.notion.getPage.bind(s.notion);
  s.notion.getPage = async (page) => {
    s.notion.getPage = read;
    trashAll(s);
    await s.edit(id, {}, { full: true });
    return read(page);
  };
  await s.sync.syncNow('change');
  expect(live(s)).toEqual([]);
  s.later(2 * MINUTE);

  expect(await app(s).syncNow('open')).toEqual({ kind: 'ask_empty', count: 1 });

  expect(await s.titles()).toEqual(['One!', 'Two']);
});

it('m15 a change held back without a request does not count as an answer', async () => {
  const { s, tasks } = await linked('One', 'Two', 'Three');
  for (const [index, task] of tasks.entries()) {
    await s.edit(task.id, { title: `${task.title}!` });
    await addTask(s, { title: `New ${index}` }, `00000000-0000-4000-8000-00000000090${index}`);
  }
  let asked = 0;
  s.notion.getPage = async () => {
    asked += 1;
    throw new NotionUnavailableError('/fake', null, 'timeout');
  };
  s.notion.fail('server_error');

  await s.sync.syncNow('change');

  expect(asked).toBe(2);
});

it('m17 the note of an unanswered change is cleared by an answer', async () => {
  const { s, tasks } = await linked('One');
  await s.edit(tasks[0]?.id ?? '', { title: 'One!' });
  const read = s.notion.getPage.bind(s.notion);
  s.notion.getPage = async () => {
    s.notion.getPage = read;
    throw new NotionUnavailableError('/fake', null, 'timeout');
  };
  await s.sync.syncNow('change');
  expect(await s.queued()).toMatchObject([{ nextTryAt: s.clock.value.ms }]);
  during(s, 'updatePage', false, async () => s.notion.fail('bad_request'));

  await s.sync.syncNow('change');

  expect(await s.queued()).toMatchObject([{ state: 'failed', nextTryAt: null }]);
});
