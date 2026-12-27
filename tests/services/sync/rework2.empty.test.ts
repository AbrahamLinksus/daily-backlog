/** R5, R6, R7, m12 and m13 of the second review, as orders of events, also across a restart. */
import { expect, it } from '@jest/globals';

import { NotionDataError } from '../../../src/domain/errors';
import { SyncService } from '../../../src/services/sync/syncService';
import { addTask, liveTitles } from './pushSetup';
import { MINUTE, syncFixture, type Synced } from './syncSetup';

const setup = syncFixture();
const trashAll = (s: Synced) => s.notion.rows.forEach((row) => (row.inTrash = true));

async function emptied(...titles: string[]) {
  const s = await setup();
  const tasks = [];
  for (const title of titles) tasks.push(await s.pulled({ title }));
  s.later(2 * MINUTE);
  trashAll(s);
  return { s, tasks };
}

async function asked(...titles: string[]) {
  const made = await emptied(...titles);
  await made.s.sync.syncNow('open');
  return made;
}

/** A restore of one task, sent while the question is open. */
async function restoreOne(s: Synced, id: string) {
  await s.edit(id, {}, { full: true });
  await s.sync.syncNow('open');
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

inBoth('Keep, a restored page live, Sync now: asks about the rest', async (app) => {
  const { s, tasks } = await asked('One', 'Two', 'Three');
  await restoreOne(s, tasks[0]?.id ?? '');
  await s.sync.answerEmpty(false, await s.asked());
  s.later(2 * MINUTE);

  expect(await app(s).syncNow('manual')).toEqual({ kind: 'ask_empty', count: 2 });

  expect(await s.titles()).toEqual(['One', 'Three', 'Two']);
});

inBoth('Keep with one task, a new one sent, Sync now: asks about the kept one', async (app) => {
  const { s } = await asked('One');
  await s.sync.answerEmpty(false, await s.asked());
  await addTask(s, { title: 'New' });
  await s.sync.syncNow('change');
  s.later(2 * MINUTE);

  expect(await app(s).syncNow('manual')).toEqual({ kind: 'ask_empty', count: 1 });

  expect(await s.titles()).toEqual(['New', 'One']);
});

inBoth('Keep, everything restored to new pages, emptied again, Sync now: asks', async (app) => {
  const { s, tasks } = await asked('One', 'Two');
  await s.sync.answerEmpty(false, await s.asked());
  s.notion.rows.clear();
  s.later(2 * MINUTE);
  for (const task of tasks) await s.edit(task.id, {}, { full: true });
  await s.sync.syncNow('open');
  expect(liveTitles(s).sort()).toEqual(['One', 'Two']);
  trashAll(s);

  expect(await app(s).syncNow('manual')).toEqual({ kind: 'ask_empty', count: 2 });

  expect(await s.titles()).toEqual(['One', 'Two']);
});

const afterIncomplete = (count: number, titles: string[]) =>
  inBoth(
    `incomplete read, create, complete read, with ${count} known: nothing sent, then asks`,
    async (app) => {
      const { s } = await emptied(...titles);
      await addTask(s, { title: 'New' });
      s.notion.incomplete = true;

      expect(await s.sync.syncNow('change')).toEqual({ kind: 'read_failed' });
      expect(s.notion.calls).not.toContain('createPage');
      s.notion.incomplete = false;

      expect(await app(s).syncNow('open')).toEqual({ kind: 'ask_empty', count });
      expect(await s.titles()).toEqual(['New', ...titles].sort());
    },
  );

afterIncomplete(1, ['One']);
afterIncomplete(3, ['One', 'Three', 'Two']);

/** Keep, a new task sent, Sync now: the question is open for the one gone task. */
async function askedAgainWithOtherRows() {
  const { s } = await asked('One');
  await s.sync.answerEmpty(false, await s.asked());
  await addTask(s, { title: 'New' });
  await s.sync.syncNow('change');
  expect(await s.sync.syncNow('manual')).toEqual({ kind: 'ask_empty', count: 1 });
  return s;
}

it('Remove takes the one gone task although other rows are there', async () => {
  const s = await askedAgainWithOtherRows();

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(['New']);
});

it('Remove after a restart asks once more before it takes it', async () => {
  const s = await askedAgainWithOtherRows();
  const restarted = new SyncService(s.deps);

  await restarted.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(['New', 'One']);
  await restarted.answerEmpty(true, await s.asked());
  expect(await s.titles()).toEqual(['New']);
});

inBoth('the question ends once every page it counted is back', async (app) => {
  const { s } = await asked('One', 'Two');
  s.notion.rows.forEach((row) => (row.inTrash = false));

  expect(await app(s).syncNow('open')).toMatchObject({ kind: 'ok' });

  expect(await s.titles()).toEqual(['One', 'Two']);
});

inBoth('a read that keeps failing shows read_failed and holds back the new task', async (app) => {
  const s = await setup();
  await s.pulled({ title: 'One' });
  await addTask(s, { title: 'New' });
  s.notion.queryRange = async () => {
    s.notion.calls.push('queryRange');
    return Promise.reject(new NotionDataError('/fake'));
  };

  await s.sync.syncNow('change');

  expect(await app(s).syncNow('change')).toEqual({ kind: 'read_failed' });
  expect(await s.state()).toEqual({ kind: 'read_failed' });
  expect(liveTitles(s)).toEqual(['One']);
});

it('m12 counts only what is still gone, and Remove takes that', async () => {
  const { s } = await asked('One', 'Two', 'Three');
  const [first] = s.notion.rows.values();
  if (first) first.inTrash = false;

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'ask_empty', count: 2 });
  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(['One']);
});
