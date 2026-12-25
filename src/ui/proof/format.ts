/** How times and recorded taps read on this screen. */
import { clockOf, dayOf, type Day } from '../../domain/dates';
import { clockText, shortDate } from '../../domain/text';
import type { Services } from '../services';

type Entry = ReturnType<Services['proof']['actions']>[number];

const KINDS: Record<string, string> = {
  complete: 'Done',
  reopen: 'Undo',
  snooze: 'Snooze',
  tomorrow: 'Move to tomorrow',
};

const dayAt = (at: Date): Day => dayOf(at.getFullYear(), at.getMonth() + 1, at.getDate());

/** '2:10:05 PM', in the phone's zone. */
function timeText(at: Date): string {
  const seconds = String(at.getSeconds()).padStart(2, '0');
  const time = clockText(clockOf(at.getHours(), at.getMinutes()));
  return time.replace(' ', `:${seconds} `);
}

/** '25 Dec, 2:10:05 PM' */
export function momentText(ms: number): string {
  const at = new Date(ms);
  return `${shortDate(dayAt(at))}, ${timeText(at)}`;
}

/**
 * The due time of a reminder just set `minutes` ahead. One that falls no more than `minutes` after
 * midnight was set the day before, so no clock is read to tell that it is tomorrow's.
 */
export function dueSentence(dueAt: number, minutes: number): string {
  const at = new Date(dueAt);
  const tomorrow = at.getHours() * 60 + at.getMinutes() <= minutes;
  return `Saved. The reminder is due ${tomorrow ? 'tomorrow ' : ''}at ${timeText(at)}.`;
}

/** `applied` is when the app logged the tap; its day is named only when it is not the tap's. */
export function actionText(entry: Entry): { what: string; tapped: string | null; applied: string } {
  const { kind, from, tappedAt } = entry.data;
  const name = KINDS[String(kind)] ?? 'Other action';
  const tap = typeof tappedAt === 'number' ? new Date(tappedAt) : null;
  const applied = new Date(entry.at);
  const sameDay = tap !== null && dayAt(tap) === dayAt(applied);
  return {
    what: `${name}, from the ${from === 'widget' ? 'widget' : 'notification'}`,
    tapped: tap && momentText(tap.getTime()),
    applied: sameDay ? timeText(applied) : momentText(entry.at),
  };
}
