/** Week as one flat list, so that it can be virtualised: each day's heading, then what it holds. */
import { addDays, type Day } from '../../../domain/dates';
import { laterOf, tasksOn, WEEK_AHEAD } from '../../../domain/rank';
import type { Task } from '../../../domain/task';

export type WeekItem =
  | { kind: 'day'; key: string; day: Day; total: number }
  | { kind: 'later'; key: string }
  | { kind: 'free'; key: string }
  | { kind: 'task'; key: string; task: Task; later: boolean; endsDay: boolean };

function rowsOf(tasks: Task[], later: boolean): WeekItem[] {
  return tasks.map((task, index) => ({
    kind: 'task',
    key: `task-${task.id}`,
    task,
    later,
    endsDay: index === tasks.length - 1,
  }));
}

/** Today and six days, each with its tasks or "Free", then "Later" when anything is in it. */
export function weekItems(tasks: Task[], today: Day): WeekItem[] {
  const items: WeekItem[] = [];
  for (let ahead = 0; ahead <= WEEK_AHEAD; ahead += 1) {
    const day = addDays(today, ahead);
    const planned = tasksOn(tasks, day);
    items.push({ kind: 'day', key: `day-${day}`, day, total: planned.length });
    if (planned.length === 0) items.push({ kind: 'free', key: `free-${day}` });
    items.push(...rowsOf(planned, false));
  }
  const later = laterOf(tasks, today);
  if (later.length === 0) return items;
  const heading: WeekItem = { kind: 'later', key: 'later' };
  // Not spread into `push`: there may be thousands.
  return items.concat(heading, rowsOf(later, true));
}
