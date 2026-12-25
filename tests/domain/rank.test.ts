import { describe, expect, it, jest } from '@jest/globals';

import { dayOf, parseClock24, parseDay } from '../../src/domain/dates';
import { backlogOf, compareRank, laterOf, leftOver, tasksOn } from '../../src/domain/rank';
import { task } from '../adapters/sqlite/fixtures';
import ranking from '../fixtures/shared/ranking-cases.json';

type CaseTask = (typeof ranking.cases)[number]['tasks'][number];

const taskOf = (row: CaseTask) =>
  task({
    ...row,
    day: row.day === null ? null : parseDay(row.day),
    time: row.time === null ? null : parseClock24(row.time),
    deadline: row.deadline === null ? null : parseDay(row.deadline),
  });

const titles = (list: { title: string }[]) => list.map((t) => t.title);

describe('shared ranking cases', () => {
  it.each(ranking.cases)('compareRank: $name', ({ tasks, order }) => {
    const list = tasks.map(taskOf);

    expect(titles([...list].sort(compareRank))).toEqual(order);
    expect(titles([...list].reverse().sort(compareRank))).toEqual(order);
  });

  it('compareRank of a task with itself is 0', () => {
    expect(compareRank(task(), task())).toBe(0);
  });
});

const today = dayOf(2026, 12, 28);
const named = (title: string, changes: Parameters<typeof task>[0] = {}) =>
  task({ id: title, title, day: null, time: null, ...changes });

describe('laterOf', () => {
  it('laterOf starts 7 days ahead, over the end of the year, by day and then rank', () => {
    const list = [
      named('far', { day: dayOf(2027, 2, 1), deadline: today }),
      named('sixth day', { day: dayOf(2027, 1, 3) }),
      named('seventh plain', { day: dayOf(2027, 1, 4), createdAt: 1 }),
      named('seventh done', { day: dayOf(2027, 1, 4), done: true }),
      named('seventh due', { day: dayOf(2027, 1, 4), deadline: today, createdAt: 9 }),
      named('no day'),
    ];

    expect(titles(laterOf(list, today))).toEqual([
      'seventh due',
      'seventh plain',
      'seventh done',
      'far',
    ]);
  });
});

describe('laterOf day order', () => {
  it('laterOf orders days across months and years without the text collator', () => {
    const days = ['2027-01-09', '2027-01-10', '2027-02-01', '2027-10-01', '2028-01-01'];
    const list = [3, 0, 4, 2, 1].map((i) =>
      named(String(days[i]), { day: parseDay(`${days[i]}`) }),
    );
    const collator = jest.spyOn(String.prototype, 'localeCompare');

    const ordered = titles(laterOf(list, today));
    const calls = collator.mock.calls.length;
    collator.mockRestore();

    expect(ordered).toEqual(days);
    expect(calls).toBe(0);
  });
});

describe('the other lists', () => {
  it('backlogOf is the open tasks without a day, ranked', () => {
    const list = [
      named('plain', { createdAt: 1 }),
      named('due', { deadline: today, createdAt: 2 }),
      named('done', { done: true }),
      named('planned', { day: today }),
    ];

    expect(titles(backlogOf(list))).toEqual(['due', 'plain']);
  });

  it('leftOver is the open tasks of earlier days, ranked', () => {
    const list = [
      named('yesterday', { day: dayOf(2026, 12, 27), createdAt: 2 }),
      named('long ago', { day: dayOf(2025, 12, 31), createdAt: 1 }),
      named('done', { day: dayOf(2026, 12, 27), done: true }),
      named('today', { day: today }),
      named('no day'),
    ];

    expect(titles(leftOver(list, today))).toEqual(['long ago', 'yesterday']);
    expect(titles(tasksOn(list, today))).toEqual(['today']);
  });
});
