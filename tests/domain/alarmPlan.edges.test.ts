import { expect, it } from '@jest/globals';

import { buildAlarmPlan } from '../../src/domain/alarmPlan';
import { clockOf, dayOf, startOfToday } from '../../src/domain/dates';
import type { Settings } from '../../src/domain/settings';
import { task } from '../adapters/sqlite/fixtures';

const now = { ms: Date.UTC(2026, 11, 31, 0, 5), day: dayOf(2026, 12, 31), time: clockOf(0, 5) };
const settings = {
  morning: clockOf(8, 0),
  evening: clockOf(21, 0),
  remindersOn: true,
  gaveUpOn: null,
} as Settings;
const own = (...tasks: ReturnType<typeof task>[]) =>
  buildAlarmPlan(tasks, settings, now).filter((a) => a.taskId !== null);

it('just after midnight, yesterday’s unanswered reminders stay beside today’s', () => {
  const yesterday = task({ day: dayOf(2026, 12, 30), time: clockOf(23, 59) });
  const today = task({ day: now.day, time: clockOf(0, 0) });

  expect(own(yesterday, today).map((a) => a.id)).toEqual([
    `task:${yesterday.id}:2026-12-30T23:59`,
    `task:${today.id}:2026-12-31T00:00`,
  ]);
});

it('a snooze on either side of the first moment of today stays', () => {
  const start = startOfToday(now);
  const at = (snoozedUntil: number) => own(task({ day: null, time: null, snoozedUntil })).length;

  expect(start).toBe(Date.UTC(2026, 11, 31));
  expect([at(start), at(start - 1)]).toEqual([1, 1]);
});

it('the 14 mornings run across the month and year end', () => {
  const ids = buildAlarmPlan([], settings, now).map((a) => a.id);

  expect(ids).toContain('morning:2027-01-13');
  expect(ids).not.toContain('morning:2027-01-14');
  expect(ids).not.toContain('evening:2026-12-30');
});
