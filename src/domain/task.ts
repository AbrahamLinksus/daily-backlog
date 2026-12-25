/** Task types (LLD §1.1). */
import type { Clock24, Day } from './dates';

export type Source = 'Chat' | 'App' | 'Notion';

/** Button labels; '' = empty. */
export interface Labels {
  done: string;
  snooze: string;
  tomorrow: string;
  pick: string;
}

export interface Task {
  id: string;
  notionPageId: string | null;
  title: string;
  day: Day | null;
  time: Clock24 | null;
  deadline: Day | null;
  done: boolean;
  doneOn: Day | null;
  notes: string;
  source: Source;
  plainLabels: boolean;
  labels: Labels;
  createdAt: number;
  snoozedUntil: number | null;
}

/** Limits of LLD §1.5, counted in code points. */
export const TITLE_MAX = 200;
export const TITLE_COUNTER_FROM = 180;
export const NOTES_MAX = 2000;

export const textLength = (text: string): number => Array.from(text).length;

/**
 * One character that shows: not a space, a control or format character or another blank mark. A
 * single class, so the search takes linear time.
 */
const VISIBLE = /[^\s\p{Cc}\p{Cf}\u115F\u1160\u3164\uFFA0\u034F\uFE00-\uFE0F]/u;

/** Cuts between code points, never inside a surrogate pair; a joined emoji can still be cut. */
const cut = (text: string, max: number): string => Array.from(text).slice(0, max).join('');

/** Trimmed and stopped at 200; null when nothing that shows is left. */
export function titleOf(text: string): string | null {
  const title = cut(text.replaceAll('\u0000', '').trim(), TITLE_MAX).trimEnd();
  return VISIBLE.test(title) ? title : null;
}

/** Stopped at 2,000; spaces and line breaks are kept. */
export const notesOf = (text: string): string => cut(text, NOTES_MAX);

export type CharacterState =
  'nothing_done' | 'started' | 'over_halfway' | 'nearly_there' | 'all_done' | 'given_up';

export interface CharacterView {
  state: CharacterState;
  line: string;
  shortLine: string;
  done: number;
  total: number;
}
