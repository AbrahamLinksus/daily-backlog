/** Snoozes and "Call it a day" (D-60), links (D-61) and the test reminder, in the test zone. */
import { describe, expect, it } from '@jest/globals';

import {
  buildAlarmPlan,
  calledOff,
  SNOOZE_MS,
  taskLink,
  testAlarm,
} from '../../src/domain/alarmPlan';
import { addDays, clockOf, dayOf, epochOf, type Day, type Now } from '../../src/domain/dates';
import type { Settings } from '../../src/domain/settings';
import type { Task } from '../../src/domain/task';
import { task } from '../adapters/sqlite/fixtures';

const at = (day: Day, hours: number, minutes: number): Now => ({
  ms: epochOf(day, clockOf(hours, minutes)),
  day,
  time: clockOf(hours, minutes),
});
const settings = {
  morning: clockOf(8, 0),
  evening: clockOf(21, 0),
  remindersOn: true,
  gaveUpOn: null,
} as Settings;
const plan = (now: Now, gaveUpOn: Day | null, ...tasks: Task[]) =>
  buildAlarmPlan(tasks, { ...settings, gaveUpOn }, now);
const snoozes = (all: ReturnType<typeof plan>) => all.filter((a) => a.kind === 'snooze');

/** A backlog task snoozed at that wall time. */
const snoozedAt = (set: Now) => task({ day: null, time: null, snoozedUntil: set.ms + SNOOZE_MS });

/** A plain day, the night the clocks go back and the one they go forward. */
const DAYS = [dayOf(2026, 12, 24), dayOf(2026, 10, 25), dayOf(2027, 3, 28)];

describe.each(DAYS)('a snooze with %s called off', (off) => {
  const before = addDays(off, -1);
  const after = addDays(off, 1);

  it.each([
    ['the evening before, ringing on it', 0, at(before, 23, 30)],
    ['just after midnight on it', 0, at(off, 0, 10)],
    ['on it, ringing that day', 0, at(off, 14, 0)],
    ['at 11:30 PM on it, ringing after midnight', 0, at(off, 23, 30)],
    ['the evening before, ringing before midnight', 1, at(before, 22, 30)],
    ['the day after', 1, at(after, 0, 10)],
  ])('set %s: %i in the plan', (_, count, set) => {
    const now = at(off, 23, 40);

    expect(snoozes(plan(now, off, snoozedAt(set)))).toHaveLength(count);
  });
});

it('a snooze set before calling it off is back under the same id after keeping going', () => {
  const thursday = dayOf(2026, 12, 24);
  const t = snoozedAt(at(thursday, 23, 30));
  const now = at(thursday, 23, 40);

  expect(snoozes(plan(now, thursday, t))).toEqual([]);
  expect(snoozes(plan(now, null, t)).map((a) => a.id)).toEqual([
    `snooze:${t.id}:${t.snoozedUntil}`,
  ]);
});

it('calling it a day keeps that evening review and the next morning', () => {
  const day = dayOf(2026, 12, 24);

  const all = plan(at(day, 15, 0), day, task({ day, time: clockOf(17, 0) }));

  expect(all.map((a) => a.id)).toEqual(
    expect.arrayContaining([`evening:${day}`, 'morning:2026-12-25']),
  );
  expect(all.filter((a) => a.taskId !== null)).toEqual([]);
});

it('task and snooze reminders link to their task by id, summaries do not', () => {
  const day = dayOf(2026, 12, 24);
  const t = task({ title: 'Ask café', day, snoozedUntil: at(day, 12, 0).ms });

  const all = plan(at(day, 7, 0), null, t);

  const links = all.filter((a) => a.taskId !== null).map((a) => a.openUrl);
  expect(links).toEqual([taskLink(t.id), taskLink(t.id)]);
  expect(taskLink(t.id)).toBe(`dailybacklog://today?task=${t.id}`);
  expect(all.find((a) => a.kind === 'morning')?.openUrl).toBe('dailybacklog://today');
  expect(all.find((a) => a.kind === 'evening')?.openUrl).toBe(`dailybacklog://review?day=${day}`);
});

it('taskLink encodes what a link cannot hold', () => {
  expect(taskLink('a b&c=#')).toBe('dailybacklog://today?task=a%20b%26c%3D%23');
});

it('testAlarm arrives 10 seconds later, names no task and has the default buttons', () => {
  const now = at(dayOf(2026, 12, 31), 23, 59);

  expect(testAlarm(now)).toStrictEqual({
    id: 'test',
    kind: 'test',
    taskId: null,
    when: { epochMs: now.ms + 10_000 },
    title: 'Test reminder',
    text: 'This is how your reminders will look and sound.',
    openUrl: 'dailybacklog://today',
    buttons: { done: 'Done and dusted', snooze: 'Snooze for 1h', tomorrow: 'Move to tomorrow' },
    taskTime: null,
  });
});

it('calledOff with no day called off keeps every snooze', () => {
  expect(calledOff(at(dayOf(2026, 12, 24), 14, 0).ms, null)).toBe(false);
});
