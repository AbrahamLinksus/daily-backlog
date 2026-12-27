/** Two syncs, offline in the middle and a busy Notion (LLD §5.3 D, §5.4). */
import { expect, it } from '@jest/globals';

import { SyncService } from '../../../src/services/sync/syncService';
import { addTask, during, liveTitles } from './pushSetup';
import { MINUTE, syncFixture, type Synced } from './syncSetup';

const setup = syncFixture();
const TITLE = 'Buy milk';

const added = async (patch = {}) => {
  const s = await setup();
  const id = await addTask(s, { title: TITLE, ...patch });
  return { s, id };
};

/** Everything is on both sides once and nothing waits. */
async function settled(s: Synced, titles: string[]) {
  expect(liveTitles(s)).toEqual(titles);
  expect(await s.titles()).toEqual(titles);
  expect(await s.queued()).toEqual([]);
}

// Two syncs.
it('a request made while a create is on its way sends it once', async () => {
  const { s } = await added();
  let second: Promise<unknown> = Promise.resolve();
  during(s, 'createPage', false, async () => {
    second = s.sync.syncNow('change');
  });

  await s.sync.syncNow('change');
  await second;

  expect(s.notion.calls.filter((call) => call === 'createPage')).toHaveLength(1);
  await settled(s, [TITLE]);
});

it('a second instance sends nothing while the first is sending', async () => {
  const { s } = await added();
  let other: string[] = [];
  during(s, 'createPage', false, async () => {
    // As long as the longest single request.
    s.later(130_000);
    s.notion.calls.length = 0;
    await new SyncService(s.deps).syncNow('open');
    other = [...s.notion.calls];
  });

  await s.sync.syncNow('open');

  expect(other).toEqual([]);
  await settled(s, [TITLE]);
});

// Offline and busy.
it('changes made offline are sent later in the order they began', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Old' });
  await addTask(s, { title: 'First' });
  await s.edit(task.id, { title: 'Second' });
  await addTask(s, { title: 'Third' }, '00000000-0000-4000-8000-0000000000aa');
  s.notion.fail('offline');
  expect(await s.sync.syncNow('change')).toMatchObject({ kind: 'offline' });
  const order: string[] = [];
  for (const call of ['createPage', 'updatePage'] as const) {
    const real = s.notion[call].bind(s.notion);
    s.notion[call] = async (target: string, fields: { title?: string }) => {
      order.push(fields.title ?? '');
      return real(target, fields);
    };
  }

  await s.sync.syncNow('change');

  expect(order).toEqual(['First', 'Second', 'Third']);
  expect(await s.queued()).toEqual([]);
});

it('offline in the middle stops and keeps the rest', async () => {
  const s = await setup();
  await addTask(s, { title: 'First' });
  await addTask(s, { title: 'Second' }, '00000000-0000-4000-8000-0000000000aa');
  s.notion.cutToMinute = false;
  during(s, 'createPage', true, async () => {
    s.notion.fail('offline');
  });

  expect(await s.sync.syncNow('change')).toMatchObject({ kind: 'offline' });
  expect(await s.queued()).toHaveLength(1);
  s.later(MINUTE + 1);
  await s.sync.syncNow('change');

  expect(liveTitles(s)).toEqual(['First', 'Second']);
  expect(await s.queued()).toEqual([]);
});

it('429 stops, keeps the change ready and says until when', async () => {
  const { s } = await added();
  during(s, 'createPage', false, async () => {
    s.notion.busy(120);
  });

  expect(await s.sync.syncNow('change')).toMatchObject({ kind: 'busy' });
  expect(await s.queued()).toMatchObject([{ op: 'create', state: 'ready' }]);
  await s.sync.syncNow('change');

  await settled(s, [TITLE]);
});
