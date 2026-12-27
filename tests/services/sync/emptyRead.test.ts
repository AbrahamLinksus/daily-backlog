/** Notion returns no rows at all (LLD §5.3 C, D-87). */
import { expect, it } from '@jest/globals';

import { dayOf } from '../../../src/domain/dates';
import { MINUTE, syncFixture } from './syncSetup';

const setup = syncFixture({ sends: false });

async function emptied(...titles: string[]) {
  const s = await setup();
  const tasks = [];
  for (const title of titles) tasks.push(await s.pulled({ title }));
  s.later(MINUTE);
  s.notion.rows.forEach((row) => (row.inTrash = true));
  s.notion.calls.length = 0;
  return { s, tasks };
}

// Notion returns nothing.
it('syncNow asks first and changes nothing', async () => {
  const { s, tasks } = await emptied('One', 'Two');

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'ask_empty', count: 2 });

  expect(await s.tasks()).toEqual(tasks);
  expect(s.notion.calls).toEqual(['queryRange']);
});

it('syncNow with no linked task does not ask', async () => {
  const s = await setup();

  expect(await s.sync.syncNow('open')).toMatchObject({ kind: 'ok' });
});

it('syncNow after an incomplete read does not ask', async () => {
  const { s } = await emptied('One');
  s.notion.incomplete = true;

  expect(await s.sync.syncNow('open')).not.toMatchObject({ kind: 'ask_empty' });
  expect(await s.titles()).toEqual(['One']);
});

it('syncNow does not count done tasks that have left the range', async () => {
  const { s, tasks } = await emptied('Old');
  const [old] = tasks;
  if (old) await s.store.mutate((tx) => tx.put({ ...old, done: true, doneOn: dayOf(2026, 10, 1) }));

  expect(await s.sync.syncNow('open')).toMatchObject({ kind: 'ok' });
  expect(await s.tasks()).toEqual([]);
});

it('answerEmpty remove takes them from the phone, with their unsent edits', async () => {
  const { s, tasks } = await emptied('One', 'Two');
  await s.edit(tasks[0]?.id ?? '', { notes: 'unsent' });
  await s.actions.add({ title: 'Never sent', day: null, time: null, deadline: null });
  await s.sync.syncNow('open');

  const published = s.native.published.length;

  await s.sync.answerEmpty(true, await s.asked());

  expect(s.native.published.length).toBeGreaterThan(published);
  expect(await s.titles()).toEqual(['Never sent']);
  expect(await s.queued()).toMatchObject([{ op: 'create' }]);
  expect(await s.state()).toMatchObject({ kind: 'ok' });
});

it('answerEmpty keep leaves them, and only Sync now asks again', async () => {
  const { s, tasks } = await emptied('One');
  await s.sync.syncNow('open');

  await s.sync.answerEmpty(false, await s.asked());

  expect(await s.state()).toMatchObject({ kind: 'ok' });
  for (const reason of ['open', 'background'] as const) {
    expect(await s.sync.syncNow(reason)).toMatchObject({ kind: 'ok' });
  }
  expect(await s.tasks()).toEqual(tasks);
  expect(s.notion.calls).not.toContain('getPage');
  expect(await s.sync.syncNow('manual')).toEqual({ kind: 'ask_empty', count: 1 });
});

it('syncNow asks again once Notion had rows in between', async () => {
  const { s } = await emptied('One');
  await s.sync.syncNow('open');
  await s.sync.answerEmpty(false, await s.asked());
  s.notion.rows.forEach((row) => (row.inTrash = false));
  await s.sync.syncNow('manual');
  s.notion.rows.forEach((row) => (row.inTrash = true));

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'ask_empty', count: 1 });
});

it('answerEmpty without a question changes nothing', async () => {
  const s = await setup();
  await s.pulled({ title: 'One' });

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(['One']);
});

// Notion returns nothing while restored tasks wait (D-87).
it('syncNow does not ask when there are only restored tasks', async () => {
  const { s, tasks } = await emptied('Restored');
  await s.edit(tasks[0]?.id ?? '', {}, { full: true });

  expect(await s.sync.syncNow('open')).toMatchObject({ kind: 'ok' });

  expect(await s.titles()).toEqual(['Restored']);
  expect(await s.queued()).toMatchObject([{ full: true }]);
});

it('syncNow counts only the ordinary tasks of a mix', async () => {
  const { s, tasks } = await emptied('Restored', 'Ordinary', 'Other');
  await s.edit(tasks[0]?.id ?? '', {}, { full: true });

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'ask_empty', count: 2 });
});

it('answerEmpty remove leaves the restored task queued', async () => {
  const { s, tasks } = await emptied('Restored', 'Ordinary');
  await s.edit(tasks[0]?.id ?? '', {}, { full: true });
  await s.sync.syncNow('open');

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(['Restored']);
  expect(await s.queued()).toMatchObject([{ full: true }]);
});

it('answerEmpty keep leaves both', async () => {
  const { s, tasks } = await emptied('Restored', 'Ordinary');
  await s.edit(tasks[0]?.id ?? '', {}, { full: true });
  await s.sync.syncNow('open');

  await s.sync.answerEmpty(false, await s.asked());
  await s.sync.syncNow('background');

  expect(await s.titles()).toEqual(['Ordinary', 'Restored']);
  expect(await s.queued()).toMatchObject([{ full: true }]);
});
