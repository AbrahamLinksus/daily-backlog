/** Every method of LLD §4.1: its change, its message and what it queues for Notion. */
import { expect, it } from '@jest/globals';

import { clockOf, dayOf } from '../../src/domain/dates';
import { task } from '../adapters/sqlite/fixtures';
import { TASK_ID } from '../fakes/fakeNative';
import { servicesFixture } from './setup';

const services = servicesFixture();
const NEW_ID = '00000000-0000-4000-8000-000000000101';
const TODAY = dayOf(2026, 12, 24);
const FRIDAY = dayOf(2026, 12, 25);

/** The services with the usual task saved: Friday, 9:30, nothing queued. */
const seeded = async (changes: Parameters<typeof task>[0] = {}) => {
  const s = await services();
  await s.store.mutate((tx) => tx.put(task({ id: TASK_ID, ...changes })));
  return s;
};

/** A task Notion already has, so that an edit is queued as an update. */
const PAGE = { notionPageId: '00000000-page' };
const newInput = { title: '  Call the bank ', day: FRIDAY, time: null, deadline: null };

it('add saves a trimmed task, queues a create and says where it ranks', async () => {
  const s = await seeded();

  const outcome = await s.actions.add(newInput);
  await s.sync.reached(1);

  expect(outcome.message).toBe('Added to Friday, ranked 2 of 2');
  expect(outcome.task).toMatchObject({ id: NEW_ID, title: 'Call the bank', source: 'App' });
  expect(await s.queued()).toMatchObject([{ taskId: NEW_ID, op: 'create', changedAt: 1000 }]);
  expect(s.native.published.at(-1)?.snapshot.days[1]?.total).toBe(2);
});

it('add without a day ranks in the backlog and drops the time', async () => {
  const s = await seeded({ day: null, time: null });

  const outcome = await s.actions.add({
    title: 'Renew passport',
    day: null,
    time: clockOf(9, 0),
    deadline: dayOf(2026, 12, 31),
  });

  expect(outcome.message).toBe('Added to your backlog, ranked 1 of 2');
  expect(outcome.task).toMatchObject({ day: null, time: null });
});

it('add and edit with a blank title save nothing and say so', async () => {
  const s = await seeded();
  const blank = { title: '   ', notes: '', deadline: null };

  const added = await s.actions.add({ ...newInput, title: ' ' });
  const edited = await s.actions.edit(TASK_ID, blank);

  expect([added.message, edited.message]).toEqual(Array(2).fill("That didn't save. Try again."));
  expect(await s.store.all()).toHaveLength(1);
  expect(await s.saved()).toMatchObject({ title: 'Water the plants' });
});

it('edit changes title, notes and deadline within their limits', async () => {
  const s = await seeded(PAGE);

  const outcome = await s.actions.edit(TASK_ID, {
    title: 'a'.repeat(201),
    notes: 'n'.repeat(2001),
    deadline: dayOf(2026, 12, 30),
  });

  expect(outcome.message).toBe('Saved');
  expect(await s.saved()).toMatchObject({
    title: 'a'.repeat(200),
    notes: 'n'.repeat(2000),
    deadline: '2026-12-30',
    day: '2026-12-25',
  });
  expect(await s.queued()).toMatchObject([{ op: 'update' }]);
});

it('edit that changes nothing writes and queues nothing', async () => {
  const s = await seeded();

  await s.actions.edit(TASK_ID, { title: 'Water the plants', notes: '', deadline: null });

  expect(await s.saved()).toMatchObject({ changedAt: 1 });
  expect(await s.queued()).toEqual([]);
});

it('edit of the deadline alone keeps over-long text from Notion whole, also when sent', async () => {
  const long = { title: 't'.repeat(300), notes: 'n'.repeat(2500) };
  const s = await seeded({ ...PAGE, ...long });

  await s.actions.edit(TASK_ID, { ...long, deadline: dayOf(2026, 12, 30) });

  // The queue names the task; what is sent is read from its row.
  expect(await s.saved()).toMatchObject({ ...long, deadline: '2026-12-30' });
  expect(await s.queued()).toMatchObject([{ taskId: TASK_ID, op: 'update' }]);
});

it('edit of the title alone cuts it and leaves over-long notes', async () => {
  const notes = 'n'.repeat(2500);
  const s = await seeded({ notes });

  await s.actions.edit(TASK_ID, { title: 'a'.repeat(201), notes, deadline: null });

  expect(await s.saved()).toMatchObject({ title: 'a'.repeat(200), notes });
});

it('setDone true then false marks and unmarks, keeping day and time', async () => {
  const s = await seeded(PAGE);

  const done = await s.actions.setDone(TASK_ID, true);
  expect(done.message).toBe('Done and dusted');
  expect(await s.saved()).toMatchObject({ done: true, doneOn: TODAY });

  const undone = await s.actions.setDone(TASK_ID, false);

  expect(undone.message).toBe('Marked as not done');
  expect(await s.saved()).toMatchObject({ done: false, doneOn: null, time: '09:30' });
  expect(await s.queued()).toMatchObject([{ op: 'update' }]);
});

it('schedule opens the task on that day, ends its snooze and names the day', async () => {
  const s = await seeded({ done: true, doneOn: TODAY, snoozedUntil: 9000 });

  const outcome = await s.actions.schedule(TASK_ID, dayOf(2026, 12, 31), clockOf(17, 30));

  expect(outcome.message).toBe('Scheduled for Thu 31 Dec at 5:30 PM');
  expect(await s.saved()).toMatchObject({
    day: '2026-12-31',
    time: '17:30',
    done: false,
    doneOn: null,
    snoozedUntil: null,
  });
  expect(await s.queued()).toHaveLength(1);
});

it('toBacklog clears day, time, done and snooze', async () => {
  const s = await seeded({ ...PAGE, done: true, doneOn: TODAY, snoozedUntil: 9000 });

  const outcome = await s.actions.toBacklog(TASK_ID);

  expect(outcome.message).toBe('Back in your backlog');
  expect(await s.saved()).toMatchObject({
    day: null,
    time: null,
    done: false,
    doneOn: null,
    snoozedUntil: null,
  });
  expect(await s.queued()).toMatchObject([{ op: 'update' }]);
});

it('toTomorrow keeps the time and says where the task went', async () => {
  const s = await seeded({ ...PAGE, day: TODAY });

  const outcome = await s.actions.toTomorrow(TASK_ID);

  expect(outcome.message).toBe('Moved to Friday');
  expect(await s.saved()).toMatchObject({ day: FRIDAY, time: '09:30' });
  expect(await s.queued()).toMatchObject([{ op: 'update', changedAt: 1000 }]);
});

it('toTomorrow onto a day of 5 tasks warns that it now has 6', async () => {
  const s = await seeded({ day: TODAY });
  await s.store.mutate(async (tx) => {
    for (let n = 2; n <= 6; n += 1) await tx.put(task({ id: `other-${n}` }));
  });

  const outcome = await s.actions.toTomorrow(TASK_ID);

  expect(outcome.message).toBe('Moved. Friday now has 6 tasks');
});

it('snooze leaves the task in Backlog with its reminder time, phone only', async () => {
  const s = await seeded({ day: null, time: null });
  // The toast reads the phone's clock at the moment of ringing, so `ms` has to be a real one.
  const ms = new Date(2026, 11, 24, 14, 10).getTime();
  s.clock.value = { ...s.clock.value, ms };

  const outcome = await s.actions.snooze(TASK_ID);

  expect(outcome.message).toBe('Snooze for 1h. Reminder at 3:10 PM');
  expect(await s.saved()).toMatchObject({ day: null, time: null, snoozedUntil: ms + 3_600_000 });
  expect(await s.queued()).toEqual([]);
});

it('snooze of a done task sets no reminder', async () => {
  const s = await seeded({ done: true, doneOn: TODAY });

  await s.actions.snooze(TASK_ID);

  expect(await s.saved()).toMatchObject({ snoozedUntil: null, changedAt: 1 });
});

it('remove of a task Notion has queues a trash and deletes the row', async () => {
  const s = await seeded(PAGE);

  const outcome = await s.actions.remove(TASK_ID);

  expect(outcome).toEqual({ task: null, message: 'Deleted' });
  expect(await s.saved()).toBeNull();
  expect(await s.queued()).toMatchObject([{ op: 'trash', pageId: '00000000-page' }]);
});

it('remove right after add leaves nothing to send', async () => {
  const s = await services();

  const added = s.actions.add(newInput);
  const removed = s.actions.remove(NEW_ID);
  await Promise.all([added, removed]);

  expect(await s.store.all()).toEqual([]);
  expect(await s.queued()).toEqual([]);
});

it('callItADay and keepGoing reverse each other', async () => {
  const s = await seeded({ day: TODAY, time: clockOf(17, 0) });
  const reminders = () => s.native.published.at(-1)?.alarms.filter((a) => a.kind === 'task');

  const stopped = await s.actions.callItADay();
  await s.sync.reached(1);

  expect(stopped.message).toBe("Today's reminders are off. See you at the evening review.");
  expect(await s.store.setting('gaveUpOn')).toBe(TODAY);
  expect(reminders()).toEqual([]);

  const resumed = await s.actions.keepGoing();
  await s.sync.reached(2);

  expect(resumed.message).toBe('Reminders are back on');
  expect(await s.store.setting('gaveUpOn')).toBeNull();
  expect(reminders()).toHaveLength(1);
  expect(await s.queued()).toEqual([]);
});

it.each([
  ['edit', (a: Actions) => a.edit(TASK_ID, { title: 'x', notes: '', deadline: null })],
  ['setDone', (a: Actions) => a.setDone(TASK_ID, true)],
  ['schedule', (a: Actions) => a.schedule(TASK_ID, FRIDAY, null)],
  ['toBacklog', (a: Actions) => a.toBacklog(TASK_ID)],
  ['toTomorrow', (a: Actions) => a.toTomorrow(TASK_ID)],
  ['snooze', (a: Actions) => a.snooze(TASK_ID)],
  ['remove', (a: Actions) => a.remove(TASK_ID)],
] as const)('%s of a task that is gone changes nothing', async (_name, run) => {
  const s = await services();

  expect(await run(s.actions)).toEqual({ task: null, message: 'Deleted' });
  expect(await s.store.all()).toEqual([]);
  expect(await s.queued()).toEqual([]);
});

type Actions = Awaited<ReturnType<typeof services>>['actions'];

it('snooze on a day called off promises no time, and keepGoing brings it back', async () => {
  const s = await seeded();
  // The plan asks which day a snooze falls on, so the moment must be that of the fake day.
  s.clock.value = { ...s.clock.value, ms: new Date(2026, 11, 24, 14, 10).getTime() };
  await s.actions.callItADay();

  const outcome = await s.actions.snooze(TASK_ID);
  await s.sync.reached(2);

  expect(outcome.message).toBe('Saved. Reminders are off for today.');
  const snoozes = () => s.native.published.at(-1)?.alarms.filter((a) => a.kind === 'snooze');
  expect(snoozes()).toEqual([]);
  await s.actions.keepGoing();
  await s.sync.reached(3);
  expect(snoozes()).toHaveLength(1);
});

it.each([
  ['on an ordinary day', false],
  ['on a day called off too', true],
])('snooze with reminders off %s saves and says they are off', async (_name, off) => {
  const s = await seeded();
  await s.store.mutate((tx) => tx.setSetting('remindersOn', false));
  if (off) await s.actions.callItADay();

  const outcome = await s.actions.snooze(TASK_ID);

  expect(outcome.message).toBe('Saved. Reminders are off.');
  expect(await s.saved()).toMatchObject({ snoozedUntil: 3_601_000 });
});
