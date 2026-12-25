/** Quick repeats, a busy store, midnight, taps from outside and a failed publish. */
import { expect, it } from '@jest/globals';

import { clockOf, dayOf } from '../../src/domain/dates';
import { StoreBusyError } from '../../src/domain/errors';
import type { TaskTx } from '../../src/ports/store';
import { task } from '../adapters/sqlite/fixtures';
import { action, TASK_ID } from '../fakes/fakeNative';
import { servicesFixture } from './setup';

const services = servicesFixture();
const TODAY = dayOf(2026, 12, 24);
const FRIDAY = dayOf(2026, 12, 25);
const NOT_SAVED = { task: null, message: "That didn't save. Try again." };

const seeded = async (changes: Parameters<typeof task>[0] = {}) => {
  const s = await services();
  await s.store.mutate((tx) => tx.put(task({ id: TASK_ID, ...changes })));
  return s;
};
type Fixture = Awaited<ReturnType<typeof seeded>>;

const at = (s: Fixture, day: typeof TODAY, time: string, ms: number) => {
  const [hours, minutes] = time.split(':').map(Number);
  s.clock.value = { ms, day, time: clockOf(hours ?? 0, minutes ?? 0) };
};

it('two actions on one task at once apply in the order they were made', async () => {
  const s = await seeded();

  const first = s.actions.toBacklog(TASK_ID);
  const second = s.actions.schedule(TASK_ID, TODAY, clockOf(18, 0));
  await Promise.all([first, second]);

  expect(await s.saved()).toMatchObject({ day: TODAY, time: '18:00' });
  expect(await s.queued()).toHaveLength(1);
});

it('a double tap on done counts as one change', async () => {
  const s = await seeded();

  const first = s.actions.setDone(TASK_ID, true);
  s.clock.value = { ...s.clock.value, ms: 1200 };
  await Promise.all([first, s.actions.setDone(TASK_ID, true)]);

  expect(await s.saved()).toMatchObject({ changedAt: 1000 });
  expect(await s.queued()).toMatchObject([{ rev: 1 }]);
});

it.each([
  ['setDone', (s: Fixture) => s.actions.setDone(TASK_ID, true)],
  ['remove', (s: Fixture) => s.actions.remove(TASK_ID)],
  ['add', (s: Fixture) => s.actions.add({ title: 'x', day: null, time: null, deadline: null })],
])('%s that hits a busy store after its write leaves nothing half done', async (_name, run) => {
  const s = await seeded();
  const mutate = s.store.mutate.bind(s.store);
  s.store.mutate = <T>(work: (tx: TaskTx) => Promise<T>) =>
    mutate((tx) => {
      tx.enqueue = async () => {
        throw new StoreBusyError('busy');
      };
      tx.remove = () => Promise.reject(new StoreBusyError('busy'));
      return work(tx);
    });

  const outcome = await run(s);
  s.store.mutate = mutate;

  expect(outcome).toEqual(NOT_SAVED);
  expect(await s.store.all()).toEqual([expect.objectContaining({ id: TASK_ID, done: false })]);
  expect(await s.queued()).toEqual([]);
  expect(s.sync.asked).toBe(0);
});

it('an action while another connection holds the database says it did not save', async () => {
  const s = await seeded();
  const other = await s.connect();
  let release = () => undefined as void;
  let locked = () => undefined as void;
  const held = new Promise<void>((resolve) => (release = resolve));
  const taken = new Promise<void>((resolve) => (locked = resolve));
  const holding = other.write(async () => {
    locked();
    await held;
  });
  await taken;

  const outcome = await s.actions.setDone(TASK_ID, true);
  release();
  await holding;

  expect(outcome).toEqual(NOT_SAVED);
  expect(await s.saved()).toMatchObject({ done: false });
});

it('an action whose first drain finds the store busy changes nothing', async () => {
  const s = await seeded();
  s.native.readActions = () => Promise.reject(new StoreBusyError('busy'));

  expect(await s.actions.setDone(TASK_ID, true)).toEqual(NOT_SAVED);
  expect(await s.saved()).toMatchObject({ done: false });
});

it('an action whose taps cannot be read is still saved', async () => {
  const s = await seeded();
  s.native.readActions = () => Promise.reject(new Error('no bridge'));

  await s.actions.setDone(TASK_ID, true);
  await s.sync.reached(1);

  expect(await s.saved()).toMatchObject({ done: true });
  expect(s.logger.lines.map((l) => l.event)).toEqual(['publish.failed']);
});

it('an action with an unexpected store error rejects and the next one still runs', async () => {
  const s = await seeded();
  const mutate = s.store.mutate.bind(s.store);
  s.store.mutate = () => Promise.reject(new Error('broken'));

  await expect(s.actions.setDone(TASK_ID, true)).rejects.toThrow('broken');
  s.store.mutate = mutate;

  expect((await s.actions.setDone(TASK_ID, true)).task).toMatchObject({ done: true });
});

it('a tap recorded before an edit in the app is applied before it', async () => {
  const s = await seeded();
  s.native.pending = [action({ kind: 'tomorrow', tapDay: TODAY, from: 'notification' })];

  await s.actions.schedule(TASK_ID, dayOf(2026, 12, 30), null);
  await s.sync.reached(1);

  expect(await s.saved()).toMatchObject({ day: '2026-12-30', time: null });
  expect(s.native.pending).toEqual([]);
});

it('a tap that comes in while an action runs is applied after it, once', async () => {
  const s = await seeded();
  const mutate = s.store.mutate.bind(s.store);
  let taps = 1;
  s.store.mutate = <T>(work: (tx: TaskTx) => Promise<T>) => {
    if (taps-- > 0) s.native.pending.push(action({ kind: 'complete' }));
    return mutate(work);
  };

  await s.actions.toBacklog(TASK_ID);
  await s.sync.reached(1);

  expect(await s.saved()).toMatchObject({ day: null, done: true });
  expect(s.native.pending).toEqual([]);
  expect(await s.queued()).toHaveLength(1);
});

it('a publish that fails after the change keeps it, and sync is still asked', async () => {
  const s = await seeded();
  s.native.beforePublish = () => {
    throw new Error('refused');
  };

  const outcome = await s.actions.setDone(TASK_ID, true);
  await s.sync.reached(1);

  expect(outcome.task).toMatchObject({ done: true });
  expect(await s.saved()).toMatchObject({ done: true });
  expect(await s.queued()).toHaveLength(1);
});

it('an action answers without waiting for a publish that hangs', async () => {
  const s = await seeded();
  s.native.publish = () => new Promise(() => undefined);

  expect((await s.actions.setDone(TASK_ID, true)).message).toBe('Done and dusted');
});

it('a tap just before midnight keeps its own day though it is saved later', async () => {
  const s = await seeded({ day: TODAY });
  at(s, TODAY, '23:59', 1000);

  const first = s.actions.setDone(TASK_ID, true);
  at(s, FRIDAY, '00:00', 61_000);
  await first;

  expect(await s.saved()).toMatchObject({ doneOn: TODAY, changedAt: 1000 });
  await s.actions.setDone(TASK_ID, true);
  expect(await s.saved()).toMatchObject({ doneOn: TODAY });
});

it('toTomorrow and snooze around midnight count from the moment of the tap', async () => {
  const s = await seeded({ day: TODAY });
  at(s, TODAY, '23:30', new Date(2026, 11, 24, 23, 30).getTime());

  expect((await s.actions.snooze(TASK_ID)).message).toContain('Reminder at 12:30 AM');
  at(s, FRIDAY, '00:00', new Date(2026, 11, 25, 0, 0).getTime());
  await s.actions.toTomorrow(TASK_ID);

  expect(await s.saved()).toMatchObject({ day: '2026-12-26' });
});

it('the flag ends at midnight: a snooze is planned again, the day after it was not', async () => {
  const s = await seeded({ day: null, time: null });
  const snoozes = () => s.native.published.at(-1)?.alarms.filter((a) => a.kind === 'snooze');
  // The plan counts days from the phone's own midnight.
  at(s, TODAY, '20:00', new Date(2026, 11, 24, 20, 0).getTime());
  await s.actions.callItADay();
  await s.actions.snooze(TASK_ID);
  await s.sync.reached(2);
  expect(snoozes()).toEqual([]);

  at(s, FRIDAY, '00:10', new Date(2026, 11, 25, 0, 10).getTime());
  await s.actions.snooze(TASK_ID);
  await s.sync.reached(3);

  expect(snoozes()).toHaveLength(1);
  const snapshot = s.native.published.at(-1)?.snapshot;
  expect([snapshot?.gaveUpOn, snapshot?.days[0]?.day]).toEqual([TODAY, FRIDAY]);
});

it('keepGoing after midnight leaves the ended flag, so no old reminder comes back', async () => {
  const s = await seeded({ day: TODAY, time: clockOf(23, 30) });
  await s.actions.callItADay();
  at(s, FRIDAY, '00:10', 2000);

  await s.actions.keepGoing();

  expect(await s.store.setting('gaveUpOn')).toBe(TODAY);
});

it('a tomorrow tap whose first read failed does not undo the newer choice', async () => {
  const s = await seeded();
  s.native.pending = [action({ kind: 'tomorrow', at: 500, from: 'notification' })];
  const read = s.native.readActions.bind(s.native);
  let failures = 1;
  s.native.readActions = () => (failures-- > 0 ? Promise.reject(new Error('no bridge')) : read());

  await s.actions.schedule(TASK_ID, dayOf(2026, 12, 30), null);
  await s.sync.reached(1);

  expect(await s.saved()).toMatchObject({ day: '2026-12-30' });
  expect(s.native.pending).toEqual([]);
});

it('a tomorrow tap made after the change still applies', async () => {
  const s = await seeded();
  await s.actions.schedule(TASK_ID, dayOf(2026, 12, 30), null);
  await s.sync.reached(1);
  s.native.pending = [action({ kind: 'tomorrow', at: 1500, from: 'notification' })];

  await s.drain.drain();

  expect(await s.saved()).toMatchObject({ day: '2026-12-25', changedAt: 1500 });
});

it('calling it a day again after midnight publishes past reminders silently', async () => {
  const s = await seeded({ day: TODAY, time: clockOf(23, 30) });
  await s.actions.callItADay();
  await s.sync.reached(1);
  at(s, FRIDAY, '00:10', 2000);

  await s.actions.callItADay();
  await s.sync.reached(2);

  expect(await s.store.setting('gaveUpOn')).toBe(FRIDAY);
  expect(s.native.published.at(-1)).toMatchObject({ quietPast: true });
});

it('after a clock that ran ahead is corrected, a tap applies and times are normal again', async () => {
  const s = await seeded();
  s.clock.value = { ...s.clock.value, ms: 900_000 };
  await s.actions.schedule(TASK_ID, dayOf(2026, 12, 30), null);
  await s.sync.reached(1);
  s.clock.value = { ...s.clock.value, ms: 7000 };
  s.native.pending = [action({ kind: 'tomorrow', at: 6000, from: 'notification' })];

  await s.drain.drain();

  expect(await s.saved()).toMatchObject({ day: '2026-12-25', changedAt: 6000 });
  expect(await s.queued()).toMatchObject([{ changedAt: 6000 }]);
});

it('an edit in the app replaces a change time that lies ahead', async () => {
  const s = await seeded({ changedAt: 900_000 });

  await s.actions.setDone(TASK_ID, true);

  expect(await s.saved()).toMatchObject({ changedAt: 1000 });
  expect(await s.queued()).toMatchObject([{ changedAt: 1000 }]);
});

it('a refused edit still hands the drained taps to the phone, and asks for no sync', async () => {
  const s = await seeded();
  s.native.pending = [action()];

  await s.actions.edit(TASK_ID, { title: ' ', notes: '', deadline: null });
  await s.publisher.publishChecked();

  expect(s.native.published).toHaveLength(2);
  expect(s.native.pending).toEqual([]);
  expect(s.sync.asked).toBe(0);
});
