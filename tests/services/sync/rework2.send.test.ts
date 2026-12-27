/** m9, m10 and m11 of the second review. */
import { expect, it } from '@jest/globals';

import { NotionUnavailableError } from '../../../src/domain/errors';
import { SyncService } from '../../../src/services/sync/syncService';
import { addTask, during, live, liveTitles } from './pushSetup';
import { MINUTE, syncFixture, type Synced } from './syncSetup';

const setup = syncFixture();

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

inBoth('m9 two changes that never get an answer do not block the third for ever', async (app) => {
  const s = await setup();
  const tasks = [];
  for (const title of ['One', 'Two', 'Three']) tasks.push(await s.pulled({ title }));
  for (const task of tasks) await s.edit(task.id, { title: `${task.title}!` });
  const dead = tasks.slice(0, 2).map((task) => task.notionPageId);
  const read = s.notion.getPage.bind(s.notion);
  s.notion.getPage = async (id) => {
    if (dead.includes(id)) throw new NotionUnavailableError('/fake', null, 'timeout');
    return read(id);
  };

  await s.sync.syncNow('change');
  await app(s).syncNow('change');

  expect(liveTitles(s).sort()).toEqual(['One', 'Three!', 'Two']);
  expect(await s.queued()).toHaveLength(2);
});

inBoth('m11 a delete and a restore of an unconfirmed new page make no second one', async (app) => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam' });
  const old = task.notionPageId ?? '';
  s.later(2 * MINUTE);
  await s.edit(task.id, {}, { full: true });
  Object.assign(s.rowOf(old), { dataSourceId: 'elsewhere' });
  s.notion.loseNextCreate();
  await s.sync.syncNow('open');
  await s.edit(task.id, {}, { op: 'trash' });
  await s.store.mutate(async (tx) => {
    await tx.put({ ...task, notionPageId: old });
    await tx.enqueue(task.id, 'update', s.clock.value.ms, true);
  });
  s.later(2 * MINUTE);

  await app(s).syncNow('open');

  expect(live(s).filter((row) => row.task.pageId !== old)).toHaveLength(1);
  expect(await s.titles()).toEqual(['Call Sam']);
  expect(await s.queued()).toEqual([]);
});

inBoth('m10 a refused create does not make every later change read first', async (app) => {
  const s = await setup();
  await s.sync.syncNow('open');
  await addTask(s, { title: 'Milk' });
  during(s, 'createPage', false, async () => s.notion.fail('bad_request'));
  await s.sync.syncNow('change');
  expect(await s.queued()).toMatchObject([{ state: 'failed' }]);
  s.notion.calls.length = 0;

  await app(s).syncNow('change');

  expect(s.notion.calls).not.toContain('queryRange');
});
