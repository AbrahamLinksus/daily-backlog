import { expect, it } from '@jest/globals';

import { dayOf } from '../../src/domain/dates';
import type { RecordedAction } from '../../src/ports/native';
import { task } from '../adapters/sqlite/fixtures';
import { action, FakeNative, TASK_ID } from '../fakes/fakeNative';
import { servicesFixture } from './setup';

const services = servicesFixture();

const ownAlarms = (native: FakeNative) =>
  (native.published.at(-1)?.alarms ?? []).filter((a) => a.taskId !== null);

async function drained(changes: Parameters<typeof task>[0], ...actions: RecordedAction[]) {
  const s = await services();
  await s.store.mutate((tx) => tx.put(task({ id: TASK_ID, ...changes })));
  s.native.pending = actions;
  const result = await s.drain.drain();
  return { ...s, result };
}

it('drain of the same action twice in one read applies it once', async () => {
  const twice = action({ kind: 'snooze' });

  const s = await drained({}, twice, { ...twice });

  expect(s.result).toMatchObject({ applied: 1 });
  expect(await s.saved()).toMatchObject({ snoozedUntil: 3_605_000 });
  expect(s.logger.lines).toHaveLength(1);
});

it('two drains at once, on two connections, apply each action once', async () => {
  const native = new FakeNative();
  const app = await services(native);
  const headless = await services(native);
  await app.seed();
  native.pending = [
    action({ id: 'a', seq: 1 }),
    action({ id: 'b', seq: 2, kind: 'reopen', at: 6000 }),
    action({ id: 'c', seq: 3, kind: 'tomorrow', at: 7000 }),
  ];

  const [one, two] = await Promise.all([app.drain.drain(), headless.drain.drain()]);

  expect(one.applied + two.applied).toBe(3);
  expect(await app.saved()).toMatchObject({ done: false, day: '2026-12-25', changedAt: 7000 });
});

it('two publishes at once from app and headless leave nothing pending and nothing twice', async () => {
  const native = new FakeNative();
  const app = await services(native);
  const headless = await services(native);
  await app.seed();
  native.pending = [action({ kind: 'tomorrow' })];

  await Promise.all([app.publisher.publish(), headless.publisher.publish()]);

  expect(native.pending).toEqual([]);
  expect(await app.saved()).toMatchObject({ day: '2026-12-25' });
  expect([...app.logger.lines, ...headless.logger.lines].map((l) => l.event)).toEqual(['action']);
});

it('publishes asked for together run one after another', async () => {
  const s = await services();
  let running = 0;
  let most = 0;
  const publish = s.native.publish.bind(s.native);
  s.native.publish = async (p) => {
    most = Math.max(most, (running += 1));
    await new Promise((resolve) => setTimeout(resolve, 2));
    running -= 1;
    return publish(p);
  };

  await Promise.all([s.publisher.publish(), s.publisher.publish(), s.publisher.publish()]);

  expect(most).toBe(1);
  expect(s.native.published).toHaveLength(3);
});

it.each(['complete', 'reopen', 'snooze', 'tomorrow'] as const)(
  '%s for a deleted or unknown task creates nothing and is acknowledged',
  async (kind) => {
    const s = await services();
    await s.seed();
    await s.store.mutate((tx) => tx.remove(TASK_ID));
    s.native.pending = [action({ kind })];

    await s.publisher.publish();

    expect(await s.store.all()).toEqual([]);
    expect(s.native.pending).toEqual([]);
  },
);

it.each(['snooze', 'tomorrow', 'complete'] as const)(
  '%s on a done task changes nothing',
  async (kind) => {
    const s = await drained(
      { done: true, doneOn: dayOf(2026, 12, 20), changedAt: 7 },
      action({ kind }),
    );

    expect(s.result).toMatchObject({ applied: 1, changed: false });
    expect(await s.saved()).toEqual(
      task({ id: TASK_ID, done: true, doneOn: dayOf(2026, 12, 20), changedAt: 7 }),
    );
  },
);

it('reopen on an open task changes nothing', async () => {
  const s = await drained({ changedAt: 7 }, action({ kind: 'reopen' }));

  expect(await s.saved()).toMatchObject({ done: false, changedAt: 7 });
});

it('actions read in reverse order are applied by seq', async () => {
  const s = await drained(
    {},
    action({ id: 'd', seq: 4, kind: 'snooze', at: 9000 }),
    action({ id: 'c', seq: 3, kind: 'reopen', at: 8000 }),
    action({ id: 'b', seq: 2, kind: 'complete', at: 7000 }),
    action({ id: 'a', seq: 1, kind: 'tomorrow', at: 6000 }),
  );

  expect(await s.saved()).toMatchObject({
    day: '2026-12-25',
    done: false,
    snoozedUntil: 3_609_000,
    changedAt: 9000,
  });
  expect(s.logger.lines.map((l) => l.data.kind)).toEqual([
    'tomorrow',
    'complete',
    'reopen',
    'snooze',
  ]);
});

it('Done then Undo brings the reminder back', async () => {
  const s = await services();
  await s.seed();
  s.native.pending = [action({ id: 'a', seq: 1 })];
  await s.publisher.publish();
  expect(ownAlarms(s.native)).toEqual([]);

  s.native.pending = [action({ id: 'b', seq: 2, kind: 'reopen', at: 6000 })];
  await s.publisher.publish();

  expect(ownAlarms(s.native).map((a) => a.id)).toEqual([`task:${TASK_ID}:2026-12-25T09:30`]);
  expect(await s.saved()).toMatchObject({ done: false, doneOn: null });
});

it.each([
  [dayOf(2026, 12, 31), '2027-01-01'],
  [dayOf(2027, 2, 28), '2027-03-01'],
  [dayOf(2028, 2, 28), '2028-02-29'],
  [dayOf(2027, 3, 27), '2027-03-28'], // clocks go forward in Europe
  [dayOf(2027, 3, 28), '2027-03-29'],
  [dayOf(2027, 10, 30), '2027-10-31'], // and back
  [dayOf(2027, 10, 31), '2027-11-01'],
])('tomorrow tapped on %s moves to %s at the same time', async (tapDay, next) => {
  const s = await drained({ day: tapDay }, action({ kind: 'tomorrow', tapDay }));

  expect(await s.saved()).toMatchObject({ day: next, time: '09:30' });
});

it('tomorrow counts from the day of the tap, not the day it is applied', async () => {
  const s = await services();
  await s.seed();
  s.clock.value = { ...s.clock.value, day: dayOf(2027, 1, 5) };
  s.native.pending = [action({ kind: 'tomorrow', tapDay: dayOf(2026, 12, 24) })];

  await s.publisher.publish();

  expect(await s.saved()).toMatchObject({ day: '2026-12-25' });
  // That day has passed by now; the task is still open and unmoved, so it stays listed (LLD 6.2).
  expect(ownAlarms(s.native).map((x) => x.id)).toEqual([`task:${TASK_ID}:2026-12-25T09:30`]);
});
