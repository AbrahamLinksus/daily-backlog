/** What the widget is given to draw (LLD §7.1). */
import type { Clock24, Day } from './dates';
import type { CharacterState } from './task';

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
