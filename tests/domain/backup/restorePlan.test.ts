import { expect, it } from '@jest/globals';

import { buildBackup } from '../../../src/domain/backup/format';
import {
  needsAsking,
  planRestore,
  sameRemovals,
  withoutPastSnoozes,
} from '../../../src/domain/backup/restorePlan';
import { clockOf, dayOf } from '../../../src/domain/dates';
import type { Task } from '../../../src/domain/task';
import { task } from '../../adapters/sqlite/fixtures';

const MADE = Date.parse('2026-12-20T10:00:30.000Z');
const SETTINGS = {
  morning: clockOf(8, 0),
  evening: clockOf(21, 0),
  remindersOn: true,
  hideNamesOnWidget: false,
  characterSoundsOn: true,
};
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const page = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const fileOf = (tasks: Task[]) =>
  buildBackup(tasks, SETTINGS, { ms: MADE, day: dayOf(2026, 12, 20), time: clockOf(11, 0) });
const titles = (tasks: { title: string }[]) => tasks.map((t) => t.title);

it('lists a task added after the backup and not in the file', () => {
  const added = task({ id: id(2), title: 'Added later', createdAt: MADE + 3_600_000 });

  const plan = planRestore(fileOf([task()]), [task(), added], []);

  expect(titles(plan.remove)).toEqual(['Added later']);
  expect(plan.update).toEqual([]);
  expect(plan.create).toEqual([]);
});

it('counts the minute of the backup as after it', () => {
  const sameMinute = task({ id: id(2), createdAt: MADE - 30_000 });
  const minuteBefore = task({ id: id(3), createdAt: MADE - 30_001 });

  const plan = planRestore(fileOf([]), [sameMinute, minuteBefore], []);

  expect(plan.remove.map((t) => t.id)).toEqual([id(2)]);
});

it('leaves an older task that was outside the range, such as a reopened one', () => {
  const reopened = task({ id: id(2), createdAt: MADE - 86_400_000 });

  expect(planRestore(fileOf([]), [reopened], []).remove).toEqual([]);
});

it('never touches a done task from before the range, in the file or not', () => {
  const old = { done: true, doneOn: dayOf(2026, 11, 1), createdAt: MADE + 60_000 };
  const inFile = task({ id: id(2), title: 'Now', createdAt: 1 });
  const now = [task({ id: id(2), title: 'Then', ...old }), task({ id: id(3), ...old })];

  const plan = planRestore(fileOf([inFile]), now, []);

  expect(plan).toEqual({ update: [], create: [], remove: [], storeSeq: 0 });
});

it('takes the values of the file and keeps the id and creation time of the phone', () => {
  const now = task({ title: 'Renamed', createdAt: 5 });

  const plan = planRestore(fileOf([task()]), [now], []);

  expect(plan.update).toEqual([{ ...fileOf([task()]).tasks[0], createdAt: 5 }]);
});

it('leaves a task that is the same', () => {
  expect(planRestore(fileOf([task()]), [task({ changedAt: 99 })], []).update).toEqual([]);
});

it('creates a task that is on the phone no more', () => {
  expect(titles(planRestore(fileOf([task()]), [], []).create)).toEqual(['Water the plants']);
});

it('matches by Notion page when the ids differ, as on a new phone', () => {
  const inFile = task({ id: id(1), notionPageId: page(1), title: 'Old name' });
  const pulled = task({ id: id(7), notionPageId: page(1), createdAt: MADE + 60_000 });

  const plan = planRestore(fileOf([inFile]), [pulled], []);

  expect(plan.create).toEqual([]);
  expect(plan.remove).toEqual([]);
  expect(plan.update.map((t) => [t.id, t.title])).toEqual([[id(7), 'Old name']]);
});

it('keeps the page the phone has for a task of the file', () => {
  const now = task({ notionPageId: page(2) });

  const plan = planRestore(fileOf([task({ notionPageId: page(1) })]), [now], []);

  expect(plan.update).toEqual([]);
});

it('never gives a second task a page that another one holds', () => {
  const file = fileOf([task({ id: id(1) }), task({ id: id(2), notionPageId: page(1) })]);
  const holder = task({ id: id(1), notionPageId: page(1) });

  const plan = planRestore(file, [holder], []);

  expect(plan.create.map((t) => [t.id, t.notionPageId])).toEqual([[id(2), null]]);
});

it('compares a done task that has left the phone with the row from Notion', () => {
  const done = { done: true, doneOn: dayOf(2026, 11, 25), notionPageId: page(1) };
  const file = fileOf([task({ ...done, title: 'Paid rent' })]);
  const same = task({ ...done, id: id(9), title: 'Paid rent', createdAt: 2 });
  const renamed = { ...same, title: 'Paid' };

  expect(planRestore(file, [], [same])).toMatchObject({ update: [], create: [] });
  expect(titles(planRestore(file, [], [renamed]).update)).toEqual(['Paid rent']);
  expect(planRestore(file, [], [renamed]).remove).toEqual([]);
});

it('never removes a row that only Notion holds', () => {
  const older = task({ id: id(9), notionPageId: page(9), createdAt: MADE + 60_000 });

  expect(planRestore(fileOf([]), [], [older]).remove).toEqual([]);
});

const removing = (...tasks: Task[]) => ({ update: [], create: [], remove: tasks, storeSeq: 1 });

it('holds for the same ids and titles in any order', () => {
  const [a, b] = [task({ id: id(1) }), task({ id: id(2) })];

  expect(sameRemovals(removing(a, b), { ...removing(b, a), storeSeq: 9 })).toBe(true);
});

it('does not hold after a task joined, left or was renamed', () => {
  const [a, b] = [task({ id: id(1) }), task({ id: id(2) })];

  expect(sameRemovals(removing(a), removing(a, b))).toBe(false);
  expect(sameRemovals(removing(a, b), removing(a))).toBe(false);
  expect(sameRemovals(removing(a), removing(b))).toBe(false);
  expect(sameRemovals(removing(a), removing({ ...a, title: 'Other' }))).toBe(false);
});

it('is asked for when a task would be removed', () => {
  expect(needsAsking(removing(task()))).toBe(true);
  expect(needsAsking(removing())).toBe(false);
});

it('drops the snoozes that are past', () => {
  const file = fileOf([
    task({ id: id(1), snoozedUntil: 50 }),
    task({ id: id(2), snoozedUntil: 51 }),
  ]);

  expect(withoutPastSnoozes(file, 50).tasks.map((t) => t.snoozedUntil)).toEqual([null, 51]);
});
