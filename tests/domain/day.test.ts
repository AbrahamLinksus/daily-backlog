import { describe, expect, it } from '@jest/globals';

import { characterView } from '../../src/domain/character';
import {
  clockOf,
  dayOf,
  parseClock24,
  type Clock24,
  type Day,
  type Now,
} from '../../src/domain/dates';
import { afterDeadline, checkWhen, dayIsFull, isLate } from '../../src/domain/day';
import { task } from '../adapters/sqlite/fixtures';
import widget from '../fixtures/shared/widget-cases.json';

const at = (day: Day, time: Clock24): Now => ({ ms: 0, day, time });
const THURSDAY = dayOf(2026, 12, 24);
const NOON = at(THURSDAY, clockOf(12, 0));

describe('isLate', () => {
  it.each([
    ['a minute ago', true, { time: clockOf(11, 59) }],
    ['this minute', false, { time: clockOf(12, 0) }],
    ['done', false, { time: clockOf(9, 0), done: true }],
    ['without a time', false, { time: null }],
    ['of an earlier day', false, { time: clockOf(9, 0), day: dayOf(2026, 12, 23) }],
    ['of no day', false, { time: clockOf(9, 0), day: null }],
  ])('isLate for a task %s is %s', (_, expected, changes) => {
    expect(isLate(task({ day: THURSDAY, ...changes }), NOON)).toBe(expected);
  });

  it('isLate at midnight drops the task of the day that ended', () => {
    const late = task({ day: THURSDAY, time: clockOf(23, 58) });

    expect(isLate(late, at(THURSDAY, clockOf(23, 59)))).toBe(true);
    expect(isLate(late, at(dayOf(2026, 12, 25), clockOf(0, 0)))).toBe(false);
  });

  it('isLate for a time the clock skips is true once the clock is past it', () => {
    const spring = dayOf(2027, 3, 28);
    const skipped = task({ day: spring, time: clockOf(2, 30) });

    expect(isLate(skipped, at(spring, clockOf(3, 0)))).toBe(true);
  });
});

// The widget's tests in Kotlin run these same cases, so the two call a task late together.
describe('the late line of the shared widget cases', () => {
  const rows = widget.snapshots.fiveOpen.days[0]?.rows ?? [];
  const tasks = rows.map((row) =>
    task({
      id: row.taskId,
      title: row.title,
      day: THURSDAY,
      time: row.time === null ? null : parseClock24(row.time),
      createdAt: row.order,
    }),
  );

  it.each([
    'a task is not late a minute before its time',
    'a task is not late in its own minute',
    'an open task past its time names itself',
  ])('in the app too: %s', (name) => {
    const shared = widget.cases.find((c) => c.name === name);
    const now = at(THURSDAY, parseClock24(shared?.now.time ?? '') ?? NOON.time);

    expect(characterView(tasks, false, now).line).toBe(shared?.expected.line);
  });
});

describe('dayIsFull', () => {
  const five = Array.from({ length: 5 }, (_, i) =>
    task({ id: String(i), day: THURSDAY, done: i === 0 }),
  );

  it('dayIsFull with 5 on the day, done ones too, is true', () => {
    expect(dayIsFull(five, THURSDAY)).toBe(true);
  });

  it('dayIsFull with 4, or without the task being moved, is false', () => {
    expect(dayIsFull(five.slice(1), THURSDAY)).toBe(false);
    expect(dayIsFull(five, THURSDAY, '2')).toBe(false);
    expect(dayIsFull(five, dayOf(2026, 12, 25))).toBe(false);
  });
});

describe('checkWhen', () => {
  const YEAR_END = at(dayOf(2026, 12, 31), clockOf(23, 59));

  it.each([
    [null, null, 'ok'],
    [null, clockOf(1, 0), 'ok'],
    [dayOf(2026, 12, 30), null, 'day_passed'],
    [dayOf(2026, 12, 31), null, 'ok'],
    [dayOf(2026, 12, 31), clockOf(23, 59), 'time_passed'],
    [dayOf(2027, 1, 1), clockOf(0, 0), 'ok'],
  ])('checkWhen %s %s at the last minute of a year is %s', (day, time, expected) => {
    expect(checkWhen(day, time, YEAR_END)).toBe(expected);
  });

  it('checkWhen for the next minute of today is ok', () => {
    expect(checkWhen(THURSDAY, clockOf(12, 1), NOON)).toBe('ok');
  });
});

describe('afterDeadline', () => {
  it.each([
    [dayOf(2027, 1, 1), dayOf(2026, 12, 31), true],
    [THURSDAY, THURSDAY, false],
    [null, THURSDAY, false],
    [THURSDAY, null, false],
  ])('afterDeadline %s with deadline %s is %s', (day, deadline, expected) => {
    expect(afterDeadline(day, deadline)).toBe(expected);
  });
});
