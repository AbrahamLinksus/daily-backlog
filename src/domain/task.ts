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

export type CharacterState =
  'nothing_done' | 'started' | 'over_halfway' | 'nearly_there' | 'all_done' | 'given_up';

export interface CharacterView {
  state: CharacterState;
  line: string;
  shortLine: string;
  done: number;
  total: number;
}
