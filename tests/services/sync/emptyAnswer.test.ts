/**
 * Remove, answered some time after the question: Notion is read again and only what the question
 * counted, is still missing and is unchanged goes. `send` stands in for what T-48 will send.
 */
import { expect, it } from '@jest/globals';

import { wallClock } from '../../../src/domain/dates';
import { toFullFields } from '../../../src/domain/sync/mapping';
import { toSend } from '../../../src/services/sync/emptyRead';
import { SyncService } from '../../../src/services/sync/syncService';
import { action } from '../../fakes/fakeNative';
import { FAKE_SOURCE } from '../../fakes/FakeNotion';
import { MINUTE, syncFixture, type Synced } from './syncSetup';

const setup = syncFixture({ sends: false });

/** Two tasks whose pages are in the trash, and the question on the screen. */
async function asked() {
  const s = await setup();
  const one = await s.pulled({ title: 'One' });
  const two = await s.pulled({ title: 'Two' });
  s.later(MINUTE);
  s.notion.rows.forEach((row) => (row.inTrash = true));
  await s.sync.syncNow('open');
  return { s, one, two };
}

/** What a sender does with one task: writes the page and clears the queued change. */
async function send(s: Synced, id: string) {
  const held = await s.get(id);
  if (!held) throw new Error('no task');
  const fields = toFullFields(held, null, wallClock);
  const row =
    held.notionPageId === null
      ? await s.notion.createPage(FAKE_SOURCE, fields)
      : await s.notion.updatePage(held.notionPageId, fields, false);
  await s.store.mutate(async (tx) => {
    await tx.put({ ...held, notionPageId: row.pageId });
    await tx.outbox.remove(id);
  });
}

const titles = ['One', 'Two'];

it('toSend while the question is open gives only the restored tasks (D-87)', async () => {
  const { s, one, two } = await asked();
  await s.edit(one.id, {}, { full: true });
  await s.edit(two.id, { notes: 'unsent' });
  const queued = await s.queued();

  expect(toSend(queued, true).map((e) => e.taskId)).toEqual([one.id]);
  expect(toSend(queued, false)).toEqual(queued);
  await s.edit(one.id, {}, { op: 'trash' });
  expect(toSend(await s.queued(), true)).toEqual([]);
});

it('answerEmpty remove after a restored task was sent removes nothing', async () => {
  const { s, one } = await asked();
  await s.edit(one.id, {}, { full: true });
  await send(s, one.id);

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(titles);
  expect(await s.state()).toMatchObject({ kind: 'ok' });
});

it('answerEmpty remove keeps a new task sent meanwhile and its unsent edit', async () => {
  const { s } = await asked();
  const { task } = await s.actions.add({ title: 'New', day: null, time: null, deadline: null });
  await send(s, task?.id ?? '');
  await s.edit(task?.id ?? '', { notes: 'unsent' });

  await s.sync.answerEmpty(true, await s.asked());

  // A page of the app's own does not count: Notion still has none of the two asked about.
  expect(await s.titles()).toEqual(['New']);
  expect(await s.queued()).toHaveLength(1);
});

it('answerEmpty remove takes only the tasks the question counted', async () => {
  const { s } = await asked();
  const { task } = await s.actions.add({ title: 'New', day: null, time: null, deadline: null });
  await send(s, task?.id ?? '');
  s.notion.rows.forEach((row) => (row.inTrash = true));

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(['New']);
});

it('answerEmpty remove keeps a task edited since the question', async () => {
  const { s, one } = await asked();
  await s.edit(one.id, { notes: 'unsent' });

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(['One']);
  expect(await s.queued()).toHaveLength(1);
});

it('answerEmpty remove keeps a task ticked outside the app since the question', async () => {
  const { s, one } = await asked();
  s.native.pending = [action({ taskId: one.id, at: s.clock.value.ms })];

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(['One']);
});

it('answerEmpty remove still keeps it after the question was asked again unseen', async () => {
  const { s, one } = await asked();
  await s.edit(one.id, { notes: 'unsent' });
  await s.sync.syncNow('background');

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(['One']);
});

it('answerEmpty remove after Sync now asked again takes the edited task too', async () => {
  const { s, one } = await asked();
  await s.edit(one.id, { notes: 'unsent' });
  await s.sync.syncNow('manual');

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual([]);
});

it('answerEmpty remove when Notion has rows again removes nothing and takes them', async () => {
  const { s, one } = await asked();
  Object.assign(s.rowOf(one.notionPageId), { inTrash: false });
  Object.assign(s.rowOf(one.notionPageId).task.fields, { title: 'Back' });

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(['Back', 'Two']);
  expect(await s.state()).toMatchObject({ kind: 'ok' });
});

it.each(['offline', 'server_error', 'no_access'] as const)(
  'answerEmpty remove with %s removes nothing and leaves the question',
  async (failure) => {
    const { s } = await asked();
    s.notion.fail(failure);

    await s.sync.answerEmpty(true, await s.asked());

    expect(await s.titles()).toEqual(titles);
    expect(await s.state()).toEqual({ kind: 'ask_empty', count: 2 });
  },
);

it('answerEmpty remove after an incomplete read removes nothing', async () => {
  const { s } = await asked();
  s.notion.incomplete = true;

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(titles);
  expect(await s.state()).toEqual({ kind: 'ask_empty', count: 2 });
});

it('answerEmpty remove after a restart asks once more before it removes', async () => {
  const { s } = await asked();
  const restarted = new SyncService(s.deps);

  await restarted.answerEmpty(true, await s.asked());
  expect(await s.titles()).toEqual(titles);
  expect(await s.state()).toEqual({ kind: 'ask_empty', count: 2 });
  await restarted.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual([]);
});

it('answerEmpty remove whose lease was taken over removes nothing', async () => {
  const { s } = await asked();
  const real = s.notion.queryRange.bind(s.notion);
  s.notion.queryRange = async (...args) => {
    await s.store.mutate((tx) => tx.sync.setMark('lease', 1));
    return real(...args);
  };

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(titles);
});

it('answerEmpty remove keeps a task snoozed since the question', async () => {
  const { s, one } = await asked();
  s.native.pending = [action({ kind: 'snooze', taskId: one.id, at: s.clock.value.ms })];

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(['One']);
});

it.each([true, false])('answerEmpty %s without a question does nothing', async (remove) => {
  const s = await setup();
  await s.pulled({ title: 'One' });
  s.notion.rows.forEach((row) => (row.inTrash = true));
  const before = await s.state();
  s.notion.calls.length = 0;

  await s.sync.answerEmpty(remove, await s.asked());

  expect(s.notion.calls).toEqual([]);
  expect(await s.state()).toEqual(before);
  expect(await s.sync.syncNow('open')).toEqual({ kind: 'ask_empty', count: 1 });
});

it('answerEmpty remove keeps a task edited since the question, after an offline sync', async () => {
  const { s, one } = await asked();
  await s.edit(one.id, { notes: 'unsent' });
  s.notion.fail('offline');
  await s.sync.syncNow('background');
  await s.sync.syncNow('background');

  await s.sync.answerEmpty(true, await s.asked());

  expect(await s.titles()).toEqual(['One']);
  expect(await s.queued()).toHaveLength(1);
});

it.each([true, false])(
  'answerEmpty %s while the lease is taken still publishes',
  async (remove) => {
    const { s } = await asked();
    await s.store.mutate((tx) => tx.sync.setMark('lease', s.clock.value.ms + MINUTE));
    const published = s.native.published.length;

    await s.sync.answerEmpty(remove, await s.asked());

    expect(s.native.published.length).toBeGreaterThan(published);
    expect(await s.titles()).toEqual(titles);
  },
);
