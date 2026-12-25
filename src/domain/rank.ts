/** Task order and the lists made from it (LLD §1.1, §1.5). */
import type { Day } from './dates';
import type { Task } from './task';

const LAST_DAY = '9999';
const LAST_TIME = '99:99';

const sortKey = (t: Task): [number, string, string, number, string] => [
  t.done ? 1 : 0,
  t.deadline ?? LAST_DAY,
  (t.day === null ? null : t.time) ?? LAST_TIME,
  t.createdAt,
  t.id,
];

/** Done last, then deadline, then time (only with a day), then age, then id. */
export function compareRank(a: Task, b: Task): number {
  const other = sortKey(b);
  for (const [i, value] of sortKey(a).entries()) {
    const against = other[i];
    if (against !== undefined && value !== against) return value < against ? -1 : 1;
  }
  return 0;
}

/** Done tasks included, ranked. */
export function tasksOn<T extends Task>(tasks: T[], day: Day): T[] {
  return tasks.filter((t) => t.day === day).sort(compareRank);
}

/** Open tasks planned on `day` or earlier, ranked. */
export function leftoversUpTo<T extends Task>(tasks: T[], day: Day): T[] {
  return tasks.filter((t) => t.day !== null && t.day <= day && !t.done).sort(compareRank);
}
