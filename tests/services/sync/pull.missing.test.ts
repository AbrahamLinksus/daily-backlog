/** Deleted, or just older than 30 days: every row of the table in LLD §5.3 B. */
import { expect, it } from '@jest/globals';

import { dayOf } from '../../../src/domain/dates';
import type { RemotePage } from '../../../src/ports/notion';
import { MINUTE, syncFixture, type Synced } from './syncSetup';

const setup = syncFixture({ sends: false });

/** Two tasks, so that hiding one never leaves Notion empty. */
async function two() {
  const s = await setup();
  const task = await s.pulled({ title: 'Gone' });
  await s.pulled({ title: 'Stays' });
  s.later(MINUTE);
  return { s, task, page: task.notionPageId ?? '' };
}

const trash = (s: Synced, page: string) => {
  s.rowOf(page).inTrash = true;
};
const move = (s: Synced, page: string) => {
  s.rowOf(page).dataSourceId = '00000000-0000-4000-8000-00000000d999';
};
const answer = (s: Synced, page: RemotePage) => {
  s.notion.getPage = async () => page;
};
const BOTH = ['Gone', 'Stays'];

// A task missing from a complete read.
it('in the trash is removed', async () => {
  const { s, page } = await two();
  trash(s, page);

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Stays']);
  expect(await s.queued()).toEqual([]);
});

it('in the trash is removed also with an unsent edit', async () => {
  const { s, task, page } = await two();
  await s.edit(task.id, { notes: 'unsent' });
  trash(s, page);

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Stays']);
  expect(await s.queued()).toEqual([]);
});

it('in another data source is removed', async () => {
  const { s, page } = await two();
  move(s, page);

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Stays']);
});

it('found done and older than 30 days is dropped', async () => {
  const { s, page } = await two();
  Object.assign(s.rowOf(page).task.fields, { done: true, doneOn: '2026-11-01' });

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Stays']);
});

it('found done, edited long ago and without a done day is dropped', async () => {
  const { s, page } = await two();
  Object.assign(s.rowOf(page).task.fields, { done: true, doneOn: null });
  s.rowOf(page).task.editedMs = Date.parse('2026-10-01T10:00:00Z');

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Stays']);
});

it('found done and old with an unsent edit is treated as a row', async () => {
  const { s, task, page } = await two();
  Object.assign(s.rowOf(page).task.fields, { done: true, doneOn: '2026-11-01' });
  await s.edit(task.id, { title: 'Edited' });

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Edited', 'Stays']);
  expect(await s.queued()).toHaveLength(1);
});

it('found in range is treated as a row', async () => {
  const { s, page } = await two();
  const row = s.rowOf(page);
  answer(s, {
    row: {
      ...row.task,
      editedMs: s.clock.value.ms,
      fields: { ...row.task.fields, title: 'Back' },
    },
    inTrash: false,
    dataSourceId: row.dataSourceId,
  });
  s.notion.hidden.add(page);

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Back', 'Stays']);
});

it('whose page lacks the columns is left alone', async () => {
  const { s, page } = await two();
  answer(s, { row: null, inTrash: false, dataSourceId: s.rowOf(page).dataSourceId });
  s.notion.hidden.add(page);

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(BOTH);
});

it('locally done and past the range is dropped without a request', async () => {
  const { s, task, page } = await two();
  await s.store.mutate((tx) => tx.put({ ...task, done: true, doneOn: dayOf(2026, 11, 1) }));
  s.notion.hidden.add(page);
  s.notion.calls.length = 0;

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Stays']);
  expect(s.notion.calls).toEqual(['queryRange']);
});

it('with 404 is noted, and removed by a second 404 at least 60 s on', async () => {
  const { s, task, page } = await two();
  s.notion.hidden.add(page);
  const first = s.clock.value.ms;

  await s.sync.syncNow('open');
  expect(await s.record(task.id)).toMatchObject({ missingSince: first });
  s.later(MINUTE - 1);
  await s.sync.syncNow('open');
  expect(await s.titles()).toEqual(BOTH);
  s.later(1);
  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Stays']);
});

it('that comes back after a 404 is no longer noted', async () => {
  const { s, task, page } = await two();
  s.notion.hidden.add(page);
  await s.sync.syncNow('open');
  s.notion.hidden.clear();

  await s.sync.syncNow('open');

  expect(await s.record(task.id)).toMatchObject({ missingSince: null });
});

it('noted by a clock that ran ahead starts its wait again', async () => {
  const { s, task, page } = await two();
  s.notion.hidden.add(page);
  await s.sync.syncNow('open');
  s.later(-10 * MINUTE);

  await s.sync.syncNow('open');

  expect(await s.record(task.id)).toMatchObject({ missingSince: s.clock.value.ms });
});

it.each([
  ['no_access', { kind: 'no_access' }],
  ['wrong_key', { kind: 'no_access' }],
] as const)('answered with %s stops and deletes nothing', async (failure, expected) => {
  const { s, page } = await two();
  const other = await s.pulled({ title: 'Also gone' });
  trash(s, page);
  trash(s, other.notionPageId ?? '');
  const real = s.notion.getPage.bind(s.notion);
  let asked = 0;
  s.notion.getPage = async (id) => {
    if ((asked += 1) === 2) s.notion.fail(failure);
    return real(id);
  };

  expect(await s.sync.syncNow('open')).toEqual(expected);
  expect(await s.titles()).toEqual(['Also gone', 'Gone', 'Stays']);
});

it.each(['offline', 'server_error', 'bad_answer'] as const)(
  'answered with %s is left for the next sync',
  async (failure) => {
    const { s, page } = await two();
    trash(s, page);
    const real = s.notion.getPage.bind(s.notion);
    s.notion.getPage = async (id) => {
      s.notion.fail(failure);
      return real(id);
    };

    await s.sync.syncNow('open');

    expect(await s.titles()).toEqual(BOTH);
  },
);

it('answered with 429 keeps the answers before it and stops', async () => {
  const { s, page } = await two();
  const other = await s.pulled({ title: 'Also gone' });
  trash(s, page);
  trash(s, other.notionPageId ?? '');
  const real = s.notion.getPage.bind(s.notion);
  let asked = 0;
  s.notion.getPage = async (id) => {
    if ((asked += 1) === 2) s.notion.busy(30);
    return real(id);
  };

  expect(await s.sync.syncNow('open')).toMatchObject({ kind: 'busy' });
  expect(await s.tasks()).toHaveLength(2);
});

it('is one of at most 20 checks in a sync, and the rest wait', async () => {
  const s = await setup();
  await s.pulled({ title: 'Stays' });
  const pages = Array.from({ length: 25 }, (_, i) => s.notion.seed({ title: `T${i}` }).pageId);
  await s.sync.syncNow('open');
  pages.forEach((page) => trash(s, page));
  s.notion.calls.length = 0;

  await s.sync.syncNow('open');

  expect(s.notion.calls.filter((call) => call === 'getPage')).toHaveLength(20);
  expect(await s.tasks()).toHaveLength(6);
  await s.sync.syncNow('open');
  expect(await s.titles()).toEqual(['Stays']);
});

it('is left alone when the read was incomplete', async () => {
  const { s, page } = await two();
  trash(s, page);
  s.notion.incomplete = true;
  s.notion.calls.length = 0;

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(BOTH);
  expect(s.notion.calls).toEqual(['queryRange']);
});

it('that changes to a restore while it is checked is not removed', async () => {
  const { s, task, page } = await two();
  trash(s, page);
  const real = s.notion.getPage.bind(s.notion);
  s.notion.getPage = async (id) => {
    await s.edit(task.id, {}, { full: true });
    return real(id);
  };

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(BOTH);
});

// A restored task that is missing.
const cases: [string, (s: Synced, page: string) => void][] = [
  ['in the trash', trash],
  ['in another data source', move],
  ['answering 404', (s, page) => void s.notion.hidden.add(page)],
];

it.each(cases)('%s is not removed, and stays queued', async (_name, make) => {
  const { s, task, page } = await two();
  await s.edit(task.id, {}, { full: true });
  make(s, page);
  s.notion.calls.length = 0;

  await s.sync.syncNow('open');
  s.later(2 * MINUTE);
  await s.sync.syncNow('open');

  expect(s.notion.calls).not.toContain('getPage');
  expect(await s.titles()).toEqual(BOTH);
  expect(await s.queued()).toMatchObject([{ full: true }]);
});

it('since deleted on the phone stays deleted', async () => {
  const { s, task, page } = await two();
  await s.edit(task.id, {}, { full: true });
  await s.edit(task.id, {}, { op: 'trash' });
  trash(s, page);

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Stays']);
  expect(await s.queued()).toMatchObject([{ op: 'trash' }]);
});
