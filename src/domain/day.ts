/** The rules about one day: late, full, and whether a chosen time still works (LLD §1.1). */
import type { Clock24, Day, Now } from './dates';
import type { Task } from './task';

/** Tasks a day holds before it is full; more than this is a lot. */
export const DAY_LIMIT = 5;

/** Planned today, still open, and its time is before now. */
export function isLate(t: Task, now: Now): boolean {
  return t.day === now.day && !t.done && t.time !== null && t.time < now.time;
}

/** Done tasks count. `exceptId` is the task being moved, which does not count against itself. */
export function dayIsFull(tasks: Task[], day: Day, exceptId?: string): boolean {
  return tasks.filter((t) => t.day === day && t.id !== exceptId).length >= DAY_LIMIT;
}

/** The current minute has passed: a reminder can no longer ring in it. No day means no time. */
export function checkWhen(
  day: Day | null,
  time: Clock24 | null,
  now: Now,
): 'ok' | 'day_passed' | 'time_passed' {
  if (day === null) return 'ok';
  if (day < now.day) return 'day_passed';
  return day === now.day && time !== null && time <= now.time ? 'time_passed' : 'ok';
}

export function afterDeadline(day: Day | null, deadline: Day | null): boolean {
  return day !== null && deadline !== null && day > deadline;
}
