/** Task order and the lists made from it (LLD §1.1, §1.5). */
import { addDays, type Day } from './dates';
import type { Task } from './task';

const LAST_DAY = '9999';
const LAST_TIME = '99:99';
/** The week list is today and this many days after it. */
export const WEEK_AHEAD = 6;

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

/** Open tasks without a day, ranked. */
export function backlogOf<T extends Task>(tasks: T[]): T[] {
  return tasks.filter((t) => t.day === null && !t.done).sort(compareRank);
}

/**
 * Days are 'YYYY-MM-DD', so `<` orders them. Not `localeCompare`, which is slow on the phone when
 * thousands of tasks are sorted.
 */
function byDayThenRank(a: Task, b: Task): number {
  if (a.day === b.day) return compareRank(a, b);
  return String(a.day) < String(b.day) ? -1 : 1;
}

/** Tasks planned past the week, done ones included: by day, then ranked. */
export function laterOf<T extends Task>(tasks: T[], today: Day): T[] {
  const weekEnd = addDays(today, WEEK_AHEAD);
  return tasks.filter((t) => t.day !== null && t.day > weekEnd).sort(byDayThenRank);
}

/** Open tasks planned before today, ranked. */
export function leftOver<T extends Task>(tasks: T[], today: Day): T[] {
  return tasks.filter((t) => t.day !== null && t.day < today && !t.done).sort(compareRank);
}
