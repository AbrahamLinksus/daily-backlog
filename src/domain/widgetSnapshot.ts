/** What the widget is given to draw (LLD §7.1). */
import { faceFor } from './character';
import { addDays, type Clock24, type Day } from './dates';
import { compareRank, tasksOn } from './rank';
import type { CharacterState, Task } from './task';
import {
  characterLines,
  clockText,
  dayName,
  dueText,
  HIDDEN_LATE_LINE,
  lateLine,
  movedLine,
} from './text';

export interface WidgetRow {
  taskId: string;
  /** Rank position ignoring done. */
  order: number;
  title: string;
  /** Due text, else the time. */
  meta: string;
  metaHot: boolean;
  done: boolean;
  time: Clock24 | null;
  lateLine: string;
}

export interface WidgetDay {
  day: Day;
  dayName: string;
  total: number;
  /** Every task of the day, 50 at most. */
  rows: WidgetRow[];
  /** Index = number done, 0 to total. */
  faces: { state: CharacterState; line: string; shortLine: string }[];
  givenUp: { line: string; shortLine: string };
  tooMany: string | null;
  movedLine: string;
}

export interface WidgetSnapshot {
  version: 1;
  connected: boolean;
  hideNames: boolean;
  gaveUpOn: Day | null;
  art: Record<CharacterState, { file: string | null; crew: string; mirror: boolean }>;
  /** Today and the next 7. */
  days: WidgetDay[];
}

const DAYS_AHEAD = 7;
const ROW_LIMIT = 50;
/** Tasks a day holds before it is called a lot. */
const DAY_LIMIT = 5;

/** Due text, else the time. A hidden name sends no title and no meta at all. */
function rowOf(t: Task, order: number, day: Day, hideNames: boolean): WidgetRow {
  const due = dueText(t, day);
  const meta = due?.text ?? (t.time === null ? '' : clockText(t.time));
  return {
    taskId: t.id,
    order,
    title: hideNames ? '' : t.title,
    meta: hideNames ? '' : meta,
    metaHot: !hideNames && (due?.hot ?? false),
    done: t.done,
    time: t.time,
    lateLine: hideNames ? HIDDEN_LATE_LINE : lateLine(t.title),
  };
}

function dayEntry(tasks: Task[], day: Day, hideNames: boolean): WidgetDay {
  const planned = tasksOn(tasks, day);
  // The rank position a task has whether it is done or not.
  const order = [...planned].sort((a, b) =>
    compareRank({ ...a, done: false }, { ...b, done: false }),
  );
  const total = planned.length;
  return {
    day,
    dayName: dayName(day),
    total,
    rows: planned.slice(0, ROW_LIMIT).map((t) => rowOf(t, order.indexOf(t) + 1, day, hideNames)),
    faces: Array.from({ length: total + 1 }, (_, done) => faceFor(done, total, day)),
    givenUp: characterLines.given_up,
    tooMany: total > DAY_LIMIT ? characterLines.tooMany : null,
    movedLine: movedLine(day, total + 1, DAY_LIMIT),
  };
}

/** Today and the next 7 days. */
export function widgetDays(tasks: Task[], today: Day, hideNames: boolean): WidgetDay[] {
  return Array.from({ length: DAYS_AHEAD + 1 }, (_, i) =>
    dayEntry(tasks, addDays(today, i), hideNames),
  );
}
