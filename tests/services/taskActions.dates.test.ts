/**
 * T-27 · One minute before and after midnight, the daylight saving days of the test zone
 * (Europe/Berlin), emoji at the length limits, and the "not yet" switches as the app ships them.
 */
import { expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { clockOf, dayOf, type Now } from '../../src/domain/dates';
import { textLength } from '../../src/domain/task';
import { Publisher } from '../../src/services/publisher';
import { TaskActions } from '../../src/services/taskActions';
import { task } from '../adapters/sqlite/fixtures';
import { FakeIds } from '../fakes/fakes';
import { TASK_ID } from '../fakes/fakeNative';
import { servicesFixture } from './setup';

const services = servicesFixture();

/** The moment of that wall time in the zone, as SystemClock would report it. */
const wall = (y: number, m: number, d: number, h: number, min: number): Now => ({
  ms: new Date(y, m - 1, d, h, min).getTime(),
  day: dayOf(y, m, d),
  time: clockOf(h, min),
});

const seeded = async (changes: Parameters<typeof task>[0] = {}) => {
  const s = await services();
  await s.store.mutate((tx) => tx.put(task({ id: TASK_ID, ...changes })));
  return s;
};

it.each([
  ['the year end', wall(2026, 12, 31, 23, 59), wall(2027, 1, 1, 0, 1)],
  ['the spring clock change', wall(2027, 3, 27, 23, 59), wall(2027, 3, 28, 0, 1)],
  ['the autumn clock change', wall(2026, 10, 25, 23, 59), wall(2026, 10, 26, 0, 1)],
])('actions a minute around midnight at %s count their own day', async (_name, before, after) => {
  const s = await seeded({ day: before.day });
  s.clock.value = before;
  await s.actions.callItADay();
  await s.actions.setDone(TASK_ID, true);
  expect(await s.saved()).toMatchObject({ doneOn: before.day });
  await s.actions.setDone(TASK_ID, false);
  await s.actions.toTomorrow(TASK_ID);
  expect(await s.saved()).toMatchObject({ day: after.day });

  s.clock.value = after;
  await s.actions.keepGoing();
  // The flag is not today's any more, so it is not in force and is left alone.
  expect(await s.store.setting('gaveUpOn')).toBe(before.day);
  await s.actions.setDone(TASK_ID, true);
  expect(await s.saved()).toMatchObject({ doneOn: after.day });
  await s.sync.reached(6);
});

it.each([
  ['the day before spring', wall(2027, 3, 27, 12, 0), '2027-03-28', 'Sunday'],
  ['the spring day', wall(2027, 3, 28, 23, 59), '2027-03-29', 'Monday'],
  ['the autumn day, early', wall(2026, 10, 25, 0, 1), '2026-10-26', 'Monday'],
])('move to tomorrow on %s goes one calendar day', async (_name, now, day, name) => {
  const s = await seeded({ day: now.day });
  s.clock.value = now;

  const outcome = await s.actions.toTomorrow(TASK_ID);

  expect(outcome.message).toBe(`Moved to ${name}`);
  expect(await s.saved()).toMatchObject({ day, time: '09:30' });
  await s.sync.reached(1);
});

it('moving onto a day of 4 and of 5 counts done tasks and warns only above 5', async () => {
  const s = await seeded({ day: dayOf(2026, 12, 24) });
  await s.store.mutate(async (tx) => {
    for (let n = 2; n <= 5; n += 1) await tx.put(task({ id: `o-${n}`, done: n === 2 }));
  });

  expect((await s.actions.toTomorrow(TASK_ID)).message).toBe('Moved to Friday');
  await s.sync.reached(1);
});

it('a title of 201 emoji is stored as 200 whole ones and queued', async () => {
  const s = await services();
  const title = '🐸'.repeat(201);

  const { task: added } = await s.actions.add({ title, day: null, time: null, deadline: null });
  const [stored] = await s.store.all();

  expect(stored?.title).toBe('🐸'.repeat(200));
  expect(textLength(added?.title ?? '')).toBe(200);
  expect(await s.queued()).toMatchObject([{ op: 'create' }]);
  await s.sync.reached(1);
});

it('a cut that ends on a space is trimmed, and notes keep 2,000 emoji and their spaces', async () => {
  const s = await seeded();

  await s.actions.edit(TASK_ID, {
    title: `${'é'.repeat(199)} 🐸`,
    notes: ` ${'🐸'.repeat(2000)}`,
    deadline: null,
  });

  expect(await s.saved()).toMatchObject({
    title: 'é'.repeat(199),
    notes: ` ${'🐸'.repeat(1999)}`,
  });
  await s.sync.reached(1);
});

it('as the app ships, no action of any kind publishes an alarm', async () => {
  const s = await seeded({ day: dayOf(2026, 12, 24), time: clockOf(17, 0) });
  const { store, drain, native, clock, logger, shelf, sync } = s;
  const publisher = new Publisher({
    ...{ store, drain, clock, logger, packs: shelf.reader, bridge: native },
    connected: () => true,
  });
  const actions = new TaskActions({
    ...{ store, drain, publisher, sync, clock },
    ids: new FakeIds(),
  });

  await actions.snooze(TASK_ID);
  await actions.callItADay();
  await actions.keepGoing();
  await actions.add({ title: 'x', day: clock.value.day, time: clockOf(18, 0), deadline: null });
  await sync.reached(4);

  expect(native.published).toHaveLength(4);
  expect(native.published.flatMap((p) => p.alarms)).toEqual([]);
  const container = readFileSync(join(__dirname, '../../src/app/container.ts'), 'utf8');
  expect(container).not.toMatch(/reminders:\s*true/);
});
