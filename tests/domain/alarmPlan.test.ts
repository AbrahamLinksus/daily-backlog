import { expect, it } from '@jest/globals';

import { buildAlarmPlan, snoozeAlarmId, taskAlarmId } from '../../src/domain/alarmPlan';
import { clockOf, dayOf, epochOf, minutesAhead, startOfToday } from '../../src/domain/dates';
import type { Settings } from '../../src/domain/settings';
import { task } from '../adapters/sqlite/fixtures';
import ids from '../fixtures/shared/alarm-ids.json';

// The moment and its wall time agree, as the plan asks the zone which day a snooze is on.
const now = {
  ms: epochOf(dayOf(2026, 12, 24), clockOf(14, 10)),
  day: dayOf(2026, 12, 24),
  time: clockOf(14, 10),
};
const settings: Settings = {
  morning: clockOf(8, 0),
  evening: clockOf(21, 0),
  remindersOn: true,
  hideNamesOnWidget: false,
  characterSoundsOn: true,
  selectedPackId: 'crew',
  gaveUpOn: null,
  dataSourceId: null,
  databaseName: null,
  backupFolderUri: null,
  lastBackup: null,
  sync: { kind: 'not_connected' },
};
const today = { day: now.day, time: clockOf(9, 30) };
const planned = (changes: Partial<Settings>, ...tasks: ReturnType<typeof task>[]) =>
  buildAlarmPlan(tasks, { ...settings, ...changes }, now);
const own = (plan: ReturnType<typeof planned>) => plan.filter((a) => a.taskId !== null);

it('alarm ids match the shared fixture', () => {
  for (const c of ids.task) expect(taskAlarmId(c.taskId, c.wall)).toBe(c.id);
  for (const c of ids.snooze) expect(snoozeAlarmId(c.taskId, c.epochMs)).toBe(c.id);
});

it('buildAlarmPlan for an open task keeps a time already past today', () => {
  const t = task({ ...today, snoozedUntil: now.ms + 60_000 });

  expect(own(planned({}, t)).map((a) => a.id)).toEqual([
    `task:${t.id}:2026-12-24T09:30`,
    `snooze:${t.id}:${now.ms + 60_000}`,
  ]);
});

it('buildAlarmPlan keeps past days of open tasks, not of done ones or ones without a time', () => {
  const past = task({ day: dayOf(2026, 12, 23), snoozedUntil: startOfToday(now) - 1 });

  expect(
    own(planned({}, past, task({ done: true }), task({ time: null }))).map((a) => a.id),
  ).toEqual([`task:${past.id}:2026-12-23T09:30`, `snooze:${past.id}:${startOfToday(now) - 1}`]);
});

it('buildAlarmPlan after midnight still leaves out the day that was given up', () => {
  const yesterday = dayOf(2026, 12, 23);
  const snoozedUntil = startOfToday(now) - 60_000;

  expect(own(planned({ gaveUpOn: yesterday }, task({ day: yesterday, snoozedUntil })))).toEqual([]);
});

it('buildAlarmPlan after giving up leaves out only today', () => {
  const later = task({ id: '00000000-0000-4000-8000-000000000002' });
  const plan = planned({ gaveUpOn: now.day }, task({ ...today, snoozedUntil: now.ms + 1 }), later);

  expect(own(plan).map((a) => a.taskId)).toEqual([later.id]);
  expect(plan.map((a) => a.id)).toContain('morning:2026-12-24');
});

it('buildAlarmPlan with reminders off is empty', () => {
  expect(planned({ remindersOn: false }, task())).toEqual([]);
});

it('buildAlarmPlan words 14 mornings and evenings from the tasks', () => {
  const due = task({ ...today, title: 'Finish chapter 3 notes', deadline: now.day });
  const other = task({ ...today, id: '00000000-0000-4000-8000-000000000002' });

  const plan = planned({}, due, other);

  expect(plan.filter((a) => a.taskId === null)).toHaveLength(28);
  expect(plan.find((a) => a.id === 'morning:2026-12-24')).toMatchObject({
    title: '2 tasks today',
    text: 'First: Finish chapter 3 notes. 1 due today',
  });
  expect(plan.find((a) => a.id === 'evening:2026-12-24')).toMatchObject({
    title: '2 tasks left',
    text: 'Decide where they go and plan Friday',
    openUrl: 'dailybacklog://review?day=2026-12-24',
  });
  expect(plan.find((a) => a.id === 'morning:2026-12-25')?.title).toBe('Nothing planned today');
});

it('buildAlarmPlan caps at 400, earliest first, and past alarms never push out coming ones', () => {
  const many = (count: number, day: typeof now.day) =>
    Array.from({ length: count }, (_, i) => task({ id: `${day}-${i}`, day }));
  const coming = many(100, dayOf(2026, 12, 25));

  const plan = buildAlarmPlan(
    [...many(500, dayOf(2026, 12, 20)), ...many(50, dayOf(2026, 12, 23)), ...coming],
    settings,
    now,
  );

  expect(plan).toHaveLength(400);
  expect(plan.filter((a) => coming.some((t) => t.id === a.taskId))).toHaveLength(100);
  expect(plan.filter((a) => a.id.startsWith('evening:'))).toHaveLength(14);
  expect(plan.filter((a) => a.id.includes('2026-12-23T'))).toHaveLength(50);
  expect(plan[0]?.id).toContain('2026-12-20T');
});

it('minutesAhead rounds up to a whole minute and crosses midnight', () => {
  const late = { ...now, ms: now.ms + 1, time: clockOf(23, 59) };

  expect(minutesAhead(late, 2)).toEqual({ day: '2026-12-25', time: '00:02' });
});

it.each([
  [false, 'Crowned it', 'Numb it for 1h', 'Brace for tomorrow'],
  [true, 'Done', 'Snooze for 1h', 'Move to tomorrow'],
])(
  'buildAlarmPlan with plain labels %s gives three buttons and no pick',
  (plainLabels, done, snooze, tomorrow) => {
    const dentist = task({ title: 'Dentist', ...today, plainLabels });

    const [first] = own(planned({}, dentist));

    expect(first?.buttons).toStrictEqual({ done, snooze, tomorrow });
  },
);

it('buildAlarmPlan with an invalid approved label shows the default on the button', () => {
  const labels = { done: 'Crowned it', snooze: '', tomorrow: 'Brace yourself', pick: '' };

  const [first] = own(planned({}, task({ title: 'Dentist', ...today, labels })));

  expect(first?.buttons?.tomorrow).toBe('Move to tomorrow');
});
