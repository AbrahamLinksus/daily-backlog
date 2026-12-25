import { expect, it } from '@jest/globals';

import { clockOf, dayOf } from '../../src/domain/dates';
import { dueText } from '../../src/domain/text';
import { widgetDays } from '../../src/domain/widgetSnapshot';
import { task } from '../adapters/sqlite/fixtures';
import cases from '../fixtures/shared/widget-cases.json';

const today = dayOf(2026, 12, 24);
const shared = cases.snapshots.fiveOpen.days[0];
const rows = shared?.rows ?? [];
const tasks = rows.map((row, i) =>
  task({
    id: row.taskId,
    title: row.title,
    day: today,
    time: row.time === null ? null : clockOf(17, 30),
    createdAt: i,
  }),
);

it('widgetDays gives the day that Kotlin reads in the shared cases', () => {
  const [day] = widgetDays(tasks, today, false);

  // A timed task ranks first, so the shared rows are compared by task, not by position.
  const byTask = (list: typeof rows) =>
    [...list].sort((a, b) => a.taskId.localeCompare(b.taskId)).map((r) => ({ ...r, order: 0 }));
  expect(byTask(day?.rows ?? [])).toEqual(byTask(rows));
  expect(day).toMatchObject({
    dayName: 'Thursday',
    total: 5,
    faces: shared?.faces,
    givenUp: shared?.givenUp,
    tooMany: null,
    movedLine: 'Moved. Thursday now has 6 tasks',
  });
});

it('widgetDays with names hidden sends no title or meta', () => {
  const [day] = widgetDays(tasks, today, true);

  expect(day?.rows[0]).toMatchObject({
    title: '',
    meta: '',
    lateLine: 'One task is still waiting.',
  });
});

it('widgetDays covers 8 days and names an empty one', () => {
  const days = widgetDays([], today, false);

  expect(days).toHaveLength(8);
  expect(days[0]).toMatchObject({ total: 0, movedLine: 'Moved to Thursday' });
  expect(days[0]?.faces[0]?.line).toBe('Nothing planned for Thursday.');
});

it('widgetDays keeps the rank of a done task', () => {
  const done = task({ day: today, time: null, deadline: today, done: true });
  const open = task({ id: '00000000-0000-4000-8000-000000000002', day: today, time: null });

  const [day] = widgetDays([open, done], today, false);

  expect(day?.rows.map((r) => [r.done, r.order])).toEqual([
    [false, 2],
    [true, 1],
  ]);
});

it.each([
  [dayOf(2026, 12, 22), 'Overdue since 22 Dec', true],
  [today, 'Due today', true],
  [dayOf(2026, 12, 25), 'Due Fri 25 Dec', true],
  [dayOf(2026, 12, 27), 'Due Sun 27 Dec', false],
])('dueText for %s is %s', (deadline, text, hot) => {
  expect(dueText({ deadline, done: false }, today)).toEqual({ text, hot });
});
