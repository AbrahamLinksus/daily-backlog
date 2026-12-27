/** Reading rows: LLD §5.3 A, through a whole sync. */
import { expect, it } from '@jest/globals';

import { MINUTE, syncFixture } from './syncSetup';

const setup = syncFixture({ sends: false });

// A row the phone does not have.
it('syncNow a new row adds the task and reports ok', async () => {
  const s = await setup();
  const row = s.notion.seed({
    title: 'Book the dentist',
    day: '2026-12-25T17:30:00+01:00',
    source: 'Chat',
    doneLabel: 'Crowned it',
  });

  const state = await s.sync.syncNow('open');

  expect(state).toEqual({ kind: 'ok', at: s.clock.value.ms });
  expect(await s.state()).toEqual(state);
  expect(await s.tasks()).toMatchObject([
    {
      notionPageId: row.pageId,
      title: 'Book the dentist',
      day: '2026-12-25',
      time: '17:30',
      source: 'Chat',
      createdAt: row.createdMs,
      labels: { done: 'Crowned it' },
    },
  ]);
  const [task] = await s.tasks();
  expect(await s.record(task?.id ?? '')).toEqual({
    base: { fields: row.fields, day: '2026-12-25', time: '17:30' },
    remoteEditedAt: row.editedMs,
    missingSince: null,
  });
  expect(await s.queued()).toEqual([]);
  expect(s.native.published.at(-1)?.alarms.length).toBeGreaterThan(0);
});

it('syncNow a new row without a title is left in Notion until it has one', async () => {
  const s = await setup();
  s.notion.seed({ title: '  ' });

  await s.sync.syncNow('open');

  expect(await s.tasks()).toEqual([]);
});

it.each(['sending', 'uncertain'] as const)(
  'syncNow a row that may be a %s create is not added a second time',
  async (createState) => {
    const s = await setup();
    await s.actions.add({ title: 'Buy bulbs', day: null, time: null, deadline: null });
    await s.store.mutate(async (tx) => {
      const [entry] = await tx.outbox.all();
      if (!entry) throw new Error('nothing queued');
      await tx.outbox.update({ ...entry, state: createState, sentAt: s.clock.value.ms });
    });
    s.notion.seed({ title: 'Buy bulbs', source: 'App' });

    await s.sync.syncNow('open');

    expect(await s.titles()).toEqual(['Buy bulbs']);
  },
);

it('syncNow a row like a create that was never sent is added', async () => {
  const s = await setup();
  await s.actions.add({ title: 'Buy bulbs', day: null, time: null, deadline: null });
  s.notion.seed({ title: 'Buy bulbs', source: 'App' });

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Buy bulbs', 'Buy bulbs']);
});

// A row the phone has.
it('syncNow changed in Notion only takes Notion', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam', day: '2026-12-25T09:00:00+01:00' });
  await s.store.mutate((tx) => tx.put({ ...task, snoozedUntil: 5 }));
  s.later(MINUTE);
  await s.inNotion(task.notionPageId, { title: 'Call Sam back', day: '2026-12-26' });

  await s.sync.syncNow('open');

  expect(await s.get(task.id)).toMatchObject({
    title: 'Call Sam back',
    day: '2026-12-26',
    time: null,
    snoozedUntil: null,
  });
});

it('syncNow unchanged keeps a snooze', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam' });
  await s.store.mutate((tx) => tx.put({ ...task, snoozedUntil: 5 }));

  await s.sync.syncNow('open');

  expect(await s.get(task.id)).toMatchObject({ snoozedUntil: 5 });
});

it('syncNow changed on the phone only keeps the change queued', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam' });
  await s.edit(task.id, { title: 'Call Sam today' });

  await s.sync.syncNow('open');

  expect(await s.get(task.id)).toMatchObject({ title: 'Call Sam today' });
  expect(await s.queued()).toHaveLength(1);
});

it('syncNow both changed to the same values settles and takes the puns of Notion', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam' });
  s.later(MINUTE);
  await s.edit(task.id, { done: true, doneOn: task.day ?? s.clock.value.day });
  await s.inNotion(task.notionPageId, {
    done: true,
    doneOn: s.clock.value.day,
    doneLabel: 'Rang it',
  });

  await s.sync.syncNow('open');

  expect(await s.queued()).toEqual([]);
  expect(await s.get(task.id)).toMatchObject({ done: true, labels: { done: 'Rang it' } });
  expect((await s.record(task.id))?.base?.fields).toMatchObject({ done: true });
});

it('syncNow settles keeping the day and time the phone shows', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam', day: '2026-12-25T09:00:00+09:00' });
  await s.store.mutate((tx) =>
    tx.sync.setRecord(task.id, {
      base: { fields: s.rowOf(task.notionPageId).task.fields, day: task.day, time: task.time },
      remoteEditedAt: null,
      missingSince: null,
    }),
  );
  await s.edit(task.id, { time: task.time });

  await s.sync.syncNow('open');

  expect(await s.get(task.id)).toMatchObject({ day: task.day, time: task.time });
  expect((await s.record(task.id))?.base).toMatchObject({ day: task.day, time: task.time });
});

it('syncNow settles with the phone day and time when Notion rewrote the time', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam', day: '2026-12-25T09:00:00+01:00' });
  // Agreed abroad: the phone showed 09:00 for this moment.
  await s.store.mutate((tx) =>
    tx.sync.setRecord(task.id, {
      base: {
        fields: { ...s.rowOf(task.notionPageId).task.fields, day: '2026-12-25T09:00:00+09:00' },
        day: task.day,
        time: task.time,
      },
      remoteEditedAt: null,
      missingSince: null,
    }),
  );
  await s.edit(task.id, { title: 'Call Sam today' });
  await s.inNotion(task.notionPageId, {
    title: 'Call Sam today',
    day: '2026-12-25T00:00:00.000+00:00',
  });

  await s.sync.syncNow('open');

  expect(await s.queued()).toEqual([]);
  expect(await s.get(task.id)).toMatchObject({ day: '2026-12-25', time: '09:00' });
  expect((await s.record(task.id))?.base).toMatchObject({ day: '2026-12-25', time: '09:00' });
});

it('syncNow both changed and the phone later keeps the phone and agrees on the row of Notion', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam', day: '2026-12-25' });
  s.later(MINUTE);
  await s.inNotion(task.notionPageId, { day: '2026-12-28', pickLabel: 'Fill a slot' });
  s.later(MINUTE);
  await s.edit(task.id, { title: 'Call Sam today' });

  await s.sync.syncNow('open');

  expect(await s.get(task.id)).toMatchObject({
    title: 'Call Sam today',
    day: '2026-12-25',
    labels: { pick: 'Fill a slot' },
  });
  expect((await s.record(task.id))?.base).toMatchObject({
    fields: { day: '2026-12-28' },
    day: '2026-12-28',
  });
  expect(await s.queued()).toHaveLength(1);
});

it('syncNow both changed and Notion later takes Notion and drops the change', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam' });
  await s.edit(task.id, { title: 'Phone words' });
  s.later(2 * MINUTE);
  await s.inNotion(task.notionPageId, { title: 'Notion words' });

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Notion words']);
  expect(await s.queued()).toEqual([]);
});

it('syncNow deleted on the phone and changed later in Notion brings the task back', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam' });
  await s.edit(task.id, {}, { op: 'trash' });
  s.later(2 * MINUTE);
  await s.inNotion(task.notionPageId, { title: 'Still wanted' });

  await s.sync.syncNow('open');

  expect(await s.tasks()).toMatchObject([{ id: task.id, title: 'Still wanted' }]);
  expect(await s.queued()).toEqual([]);
});

it('syncNow deleted on the phone and later than Notion stays deleted and queued', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam' });
  s.later(2 * MINUTE);
  await s.edit(task.id, {}, { op: 'trash' });

  await s.sync.syncNow('open');

  expect(await s.tasks()).toEqual([]);
  expect(await s.queued()).toMatchObject([{ op: 'trash' }]);
});
