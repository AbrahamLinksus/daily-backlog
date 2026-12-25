/**
 * T-27 · A store that fails at every statement and at the commit, two actions at once, reverses
 * after newer changes, deleted tasks and failing publishes.
 */
import { expect, it } from '@jest/globals';

import { dayOf } from '../../src/domain/dates';
import { StoreBusyError } from '../../src/domain/errors';
import type { TaskActions } from '../../src/services/taskActions';
import { task } from '../adapters/sqlite/fixtures';
import { action, FakeNative, TASK_ID } from '../fakes/fakeNative';
import { faultyFixture } from './faultyStore';
import { servicesFixture } from './setup';

const services = servicesFixture();
const faulty = faultyFixture();
const TODAY = dayOf(2026, 12, 24);
const FRIDAY = dayOf(2026, 12, 25);
const NOT_SAVED = { task: null, message: "That didn't save. Try again." };
const input = { title: 'New one', day: FRIDAY, time: null, deadline: null };

type Run = (a: TaskActions) => Promise<unknown>;
const EVERY: [string, Run][] = [
  ['add', (a) => a.add(input)],
  ['edit', (a) => a.edit(TASK_ID, { title: 'x', notes: 'y', deadline: FRIDAY })],
  ['setDone', (a) => a.setDone(TASK_ID, true)],
  ['schedule', (a) => a.schedule(TASK_ID, dayOf(2026, 12, 30), null)],
  ['toBacklog', (a) => a.toBacklog(TASK_ID)],
  ['toTomorrow', (a) => a.toTomorrow(TASK_ID)],
  ['snooze', (a) => a.snooze(TASK_ID)],
  ['remove', (a) => a.remove(TASK_ID)],
  ['callItADay', (a) => a.callItADay()],
  ['keepGoing', (a) => a.keepGoing()],
];

/** The services with a task saved, ready to fail at `failAt`; keepGoing has a flag to clear. */
async function armed(name: string, failAt: number, error: Error) {
  const s = await faulty();
  if (name === 'keepGoing') await s.store.mutate((tx) => tx.setSetting('gaveUpOn', TODAY));
  const before = await s.state();
  s.arm(failAt, error);
  return { ...s, before };
}

it.each(EVERY)('%s: busy at each step saves nothing at all', async (name, run) => {
  let failAt = 1;
  for (; failAt < 30; failAt += 1) {
    const s = await armed(name, failAt, new StoreBusyError('busy'));
    const outcome = await run(s.actions);
    const hit = s.fault.hit;
    s.arm(0);
    if (!hit) {
      await s.sync.reached(1);
      break;
    }
    expect([failAt, outcome]).toEqual([failAt, NOT_SAVED]);
    // The send queue and `store_seq` included: the whole transaction is gone.
    expect([failAt, await s.state()]).toEqual([failAt, s.before]);
    expect(s.sync.asked).toBe(0);
  }
  expect(failAt).toBeGreaterThan(2);
});

it.each(EVERY)('%s: another error at each step rejects and saves nothing', async (name, run) => {
  let failAt = 1;
  for (; failAt < 30; failAt += 1) {
    const s = await armed(name, failAt, new Error('disk'));
    const message = await run(s.actions).then(
      () => 'saved',
      (error: Error) => error.message,
    );
    if (!s.fault.hit) {
      await s.sync.reached(1);
      break;
    }
    s.arm(0);
    expect([failAt, message]).toEqual([failAt, 'disk']);
    expect([failAt, await s.state()]).toEqual([failAt, s.before]);
  }
  expect(failAt).toBeGreaterThan(2);
});

it('busy at each step of the first drain: the tap is applied once or kept', async () => {
  for (let failAt = 1; failAt < 40; failAt += 1) {
    const native = new FakeNative();
    const s = await faulty(native);
    native.pending = [action({ kind: 'complete' })];
    s.arm(failAt, new StoreBusyError('busy'));
    const outcome = await s.actions.toTomorrow(TASK_ID);
    const hit = s.fault.hit;
    s.arm(0);
    if (!hit) {
      await s.sync.reached(1);
      break;
    }
    expect(outcome).toEqual(NOT_SAVED);
    await s.publisher.publish();
    const { tasks, outbox } = await s.state();
    expect([failAt, tasks[0]?.done, tasks[0]?.day]).toEqual([failAt, true, FRIDAY]);
    expect(outbox).toHaveLength(1);
    expect(native.pending).toEqual([]);
  }
});

const seeded = async (changes: Parameters<typeof task>[0] = {}) => {
  const s = await services();
  await s.store.mutate((tx) => tx.put(task({ id: TASK_ID, notionPageId: 'page', ...changes })));
  return s;
};

it('remove then every other action on the same task, at once: it stays deleted', async () => {
  const s = await seeded();

  const all = [s.actions.remove(TASK_ID), ...EVERY.slice(1, 8).map(([, run]) => run(s.actions))];
  const outcomes = await Promise.all(all);

  expect(outcomes).toEqual(Array(8).fill({ task: null, message: 'Deleted' }));
  expect(await s.store.all()).toEqual([]);
  expect(await s.queued()).toMatchObject([{ op: 'trash' }]);
  await s.sync.reached(8);
});

it('done and not done at once end as the later call says', async () => {
  const s = await seeded();

  await Promise.all([s.actions.setDone(TASK_ID, true), s.actions.setDone(TASK_ID, false)]);

  expect(await s.saved()).toMatchObject({ done: false, doneOn: null });
  expect(await s.queued()).toMatchObject([{ op: 'update', rev: 2 }]);
  await s.sync.reached(2);
});

it('tomorrow from a notification and in the app at once moves one day only', async () => {
  const s = await seeded({ day: TODAY });
  s.native.pending = [action({ kind: 'tomorrow', from: 'notification' })];

  await Promise.all([s.actions.toTomorrow(TASK_ID), s.publisher.publish()]);

  expect(await s.saved()).toMatchObject({ day: FRIDAY });
  expect(await s.queued()).toHaveLength(1);
  await s.sync.reached(1);
});

it('two sets of actions on one database file never split task and send queue', async () => {
  const first = await seeded();
  const second = await services(first.native);

  await Promise.all([
    first.actions.schedule(TASK_ID, dayOf(2026, 12, 30), null),
    second.actions.setDone(TASK_ID, true),
  ]);

  expect(await first.saved()).toMatchObject({ day: '2026-12-30', done: true });
  expect(await first.queued()).toMatchObject([{ op: 'update', rev: 2 }]);
  await Promise.all([first.sync.reached(1), second.sync.reached(1)]);
});

it('mark as not done after the task was moved keeps the newer day', async () => {
  const s = await seeded();
  await s.actions.setDone(TASK_ID, true);
  await s.actions.schedule(TASK_ID, dayOf(2026, 12, 30), null);
  const before = await s.saved();

  await s.actions.setDone(TASK_ID, false);

  expect(await s.saved()).toEqual(before);
  await s.sync.reached(3);
});

it('widget undo recorded after a newer edit in the app keeps the edit', async () => {
  const s = await seeded();
  s.native.pending = [action({ kind: 'complete' })];
  await s.actions.edit(TASK_ID, { title: 'Newer', notes: '', deadline: null });
  s.native.pending = [action({ id: 'undo', seq: 2, kind: 'reopen', at: 6000 })];

  await s.drain.drain();

  expect(await s.saved()).toMatchObject({ title: 'Newer', done: false, doneOn: null });
  await s.sync.reached(1);
});

it('a reverse of each action on a task deleted meanwhile does not bring it back', async () => {
  const s = await seeded();
  await s.actions.remove(TASK_ID);
  s.native.pending = [action({ kind: 'reopen' })];

  expect((await s.actions.setDone(TASK_ID, false)).message).toBe('Deleted');
  expect(await s.store.all()).toEqual([]);
  expect(await s.queued()).toMatchObject([{ op: 'trash' }]);
  await s.sync.reached(2);
});

it('a failed publish of call it a day stays quiet at the next action', async () => {
  const s = await seeded({ day: TODAY });
  s.native.beforePublish = () => {
    throw new Error('refused');
  };
  await s.actions.callItADay();
  await s.sync.reached(1);
  s.native.beforePublish = () => undefined;

  await s.actions.setDone(TASK_ID, true);
  await s.sync.reached(2);
  await s.actions.keepGoing();
  await s.sync.reached(3);

  expect(s.native.published.map((p) => p.quietPast)).toEqual([true, false]);
});

it('every publish after an action carries the change that was just saved', async () => {
  const s = await seeded({ day: TODAY });
  for (const [, run] of EVERY) {
    await run(s.actions);
  }
  await s.sync.reached(EVERY.length);

  expect(s.native.published.at(-1)?.storeSeq).toBe(await s.store.storeSeq());
});
