import { expect, it } from '@jest/globals';

import { dayOf } from '../../src/domain/dates';
import { action, FakeNative, TASK_ID } from '../fakes/fakeNative';
import { task } from '../adapters/sqlite/fixtures';
import { servicesFixture } from './setup';

const services = servicesFixture();

it.each([
  ['complete', { done: true, doneOn: '2026-12-24', snoozedUntil: null }],
  ['snooze', { done: false, snoozedUntil: 3_605_000 }],
  ['tomorrow', { day: '2026-12-25', time: '09:30', snoozedUntil: null }],
] as const)('drain %s changes the task and keeps the tap time', async (kind, expected) => {
  const s = await services();
  await s.seed();
  s.native.pending = [action({ kind })];

  await s.drain.drain();

  expect(await s.saved()).toMatchObject({ ...expected, changedAt: 5000 });
});

it('drain reopen after complete, in seq order, leaves the task open', async () => {
  const s = await services();
  await s.seed();
  s.native.pending = [action({ id: 'b', seq: 2, kind: 'reopen' }), action()];

  const result = await s.drain.drain();

  expect(await s.saved()).toMatchObject({ done: false, doneOn: null });
  expect(result).toMatchObject({ applied: 2, changed: true, seq: 2 });
});

it('drain replayed after a crash before the acknowledgement changes nothing twice', async () => {
  const native = new FakeNative();
  const before = await services(native);
  await before.seed();
  native.pending = [action({ kind: 'tomorrow', tapDay: dayOf(2026, 12, 24) })];
  await before.drain.drain();
  await before.store.mutate((tx) => tx.put(task({ day: dayOf(2026, 12, 30) })));

  // A new process: the action is still with Kotlin.
  const after = await services(native);
  const result = await after.drain.drain();

  expect(await after.saved()).toMatchObject({ day: '2026-12-30' });
  expect(result).toMatchObject({ applied: 0, changed: false });
  expect(result.ids).toHaveLength(1);
  expect(after.logger.lines).toHaveLength(0);
});

it('drain for a task that is gone is applied and changes nothing', async () => {
  const s = await services();
  s.native.pending = [action()];

  expect(await s.drain.drain()).toMatchObject({ applied: 1, changed: false });
});

it('drain logs a tap with what was tapped, where and when', async () => {
  const s = await services();
  await s.seed();
  s.native.pending = [action({ kind: 'snooze', from: 'notification' })];

  await s.drain.drain();

  expect(s.logger.lines.map(({ event, data }) => ({ event, data }))).toEqual([
    {
      event: 'action',
      data: {
        kind: 'snooze',
        from: 'notification',
        taskId: TASK_ID,
        tappedAt: 5000,
        outcome: 'changed',
      },
    },
  ]);
});

it.each([
  ['complete', false, 1],
  ['reopen', true, 1],
  ['tomorrow', false, 1],
  ['snooze', false, 0],
] as const)('drain %s queues its change, dated at the tap', async (kind, done, count) => {
  const s = await services();
  await s.store.mutate((tx) => tx.put(task({ id: TASK_ID, done })));
  s.native.pending = [action({ kind })];

  await s.drain.drain();

  const queued = await s.queued();
  expect(queued).toHaveLength(count);
  expect(queued.every((e) => e.op === 'create' && e.changedAt === 5000)).toBe(true);
});

it('drain that cannot queue the change leaves the action unapplied', async () => {
  const s = await services();
  await s.seed();
  s.native.pending = [action()];
  const mutate = s.store.mutate.bind(s.store);
  s.store.mutate = (work) =>
    mutate((tx) => {
      tx.enqueue = () => Promise.reject(new Error('busy'));
      return work(tx);
    });

  await expect(s.drain.drain()).rejects.toThrow('busy');
  s.store.mutate = mutate;

  expect(await s.saved()).toMatchObject({ done: false });
  expect(await s.drain.drain()).toMatchObject({ applied: 1, changed: true });
});

it('drain skips a tomorrow tap older than the last change of the task', async () => {
  const s = await services();
  s.clock.value = { ...s.clock.value, ms: 10_000 };
  await s.store.mutate((tx) => tx.put(task({ id: TASK_ID, changedAt: 6000 })));
  s.native.pending = [action({ kind: 'tomorrow', at: 5000 })];

  const result = await s.drain.drain();

  expect(result).toMatchObject({ applied: 1, changed: false });
  expect(await s.saved()).toMatchObject({ day: '2026-12-25', changedAt: 6000 });
  expect(await s.queued()).toEqual([]);
});

it('drain of an older tick applies it and never moves the change time back', async () => {
  const s = await services();
  s.clock.value = { ...s.clock.value, ms: 10_000 };
  await s.store.mutate((tx) => tx.put(task({ id: TASK_ID, changedAt: 6000 })));
  s.native.pending = [action({ at: 5000 })];

  await s.drain.drain();

  expect(await s.saved()).toMatchObject({ done: true, changedAt: 6000 });
  expect(await s.queued()).toMatchObject([{ changedAt: 6000 }]);
});
