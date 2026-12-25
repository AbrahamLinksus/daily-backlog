/** The four button labels of a task, always valid (LLD §2). */
import type { Day } from './dates';
import { PUN_MATCHES } from './punMatches';
import type { Labels, Task } from './task';
import { dayName } from './text';

export type LabelKind = 'done' | 'snooze' | 'tomorrow' | 'pick';

const MAX_LENGTH = 21;

const REQUIRED: Partial<Record<LabelKind, RegExp>> = { snooze: /1h/, tomorrow: /tomorrow/i };

const PLAIN: Readonly<Labels> = {
  done: 'Done',
  snooze: 'Snooze for 1h',
  tomorrow: 'Move to tomorrow',
  pick: 'Pick a day',
};

const DEFAULTS: Readonly<Labels> = {
  done: 'Done and dusted',
  snooze: 'Snooze for 1h',
  tomorrow: 'Move to tomorrow',
  pick: 'Pencil it in',
};

/** 1 to 21 code points once trimmed, with the words its button needs. */
export function isValidLabel(kind: LabelKind, text: string): boolean {
  const trimmed = text.trim();
  const length = Array.from(trimmed).length;
  return length >= 1 && length <= MAX_LENGTH && (REQUIRED[kind]?.test(trimmed) ?? true);
}

function wordMatch(title: string): Labels | undefined {
  const match = PUN_MATCHES.find(([words]) => words.test(title));
  if (match === undefined) return undefined;
  const [, done, snooze, tomorrow, pick] = match;
  return { done, snooze, tomorrow, pick };
}

/** Approved labels, each replaced by its default when broken. */
function approved(own: Labels): Labels {
  const orDefault = (kind: LabelKind) =>
    isValidLabel(kind, own[kind]) ? own[kind].trim() : DEFAULTS[kind];
  return {
    done: orDefault('done'),
    snooze: orDefault('snooze'),
    tomorrow: orDefault('tomorrow'),
    pick: orDefault('pick'),
  };
}

/** Plain labels win, then the approved ones; a word match only when none was approved. */
export function labelsFor(t: Pick<Task, 'title' | 'plainLabels' | 'labels'>): Labels {
  if (t.plainLabels) return { ...PLAIN };
  const { done, snooze, tomorrow, pick } = t.labels;
  const noneApproved = [done, snooze, tomorrow, pick].every((label) => label.trim() === '');
  if (!noneApproved) return approved(t.labels);
  return wordMatch(t.title) ?? { ...DEFAULTS };
}

/** What the button does, in plain words. `day` is the day the Tomorrow button moves to. */
export function plainAction(kind: LabelKind, day: Day): string {
  const actions: Labels = {
    done: PLAIN.done,
    snooze: 'Remind me in 1h',
    tomorrow: `Move to ${dayName(day)}`,
    pick: PLAIN.pick,
  };
  return actions[kind];
}
