/**
 * T-27 · The snooze toast names the time the reminder really rings, also when the hour crosses a
 * daylight saving change (Europe/Berlin).
 */
import { expect, it } from '@jest/globals';

import { clockOf, dayOf } from '../../src/domain/dates';
import { TASK_ID } from '../fakes/fakeNative';
import { servicesFixture } from './setup';

const services = servicesFixture();

it.each([
  // 01:30 plus one hour: 02:00 to 03:00 does not exist that night.
  ['spring', dayOf(2027, 3, 28), Date.UTC(2027, 2, 28, 0, 30), clockOf(1, 30), '3:30 AM'],
  // The first 02:30 plus one hour is the second 02:30.
  ['autumn', dayOf(2026, 10, 25), Date.UTC(2026, 9, 25, 0, 30), clockOf(2, 30), '2:30 AM'],
])('snooze over the %s clock change names the time it rings', async (_n, day, ms, time, rings) => {
  const s = await services();
  await s.seed();
  s.clock.value = { ms, day, time };

  const outcome = await s.actions.snooze(TASK_ID);
  await s.sync.reached(1);

  expect(outcome.message).toBe(`Snooze for 1h. Reminder at ${rings}`);
});
