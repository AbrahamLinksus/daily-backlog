/** Words shown to the owner (docs/CONVENTIONS.md section 1). */
import { daysBetween, weekdayOf, type Clock24, type Day } from './dates';
import type { Labels } from './task';

export const APP_NAME = 'Daily Backlog';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NUMBER_WORDS = ['One', 'Two', 'Three', 'Four', 'Five'];

const tasksWord = (count: number): string => (count === 1 ? 'task' : 'tasks');
const numberWord = (count: number): string => NUMBER_WORDS[count - 1] ?? String(count);

export const dayName = (day: Day): string => DAY_NAMES[weekdayOf(day)] ?? '';

/** '22 Dec' */
export const shortDate = (day: Day): string =>
  `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1] ?? ''}`;

/** '5:30 PM' */
export function clockText(time: Clock24): string {
  const hours = Number(time.slice(0, 2));
  return `${hours % 12 || 12}:${time.slice(3)} ${hours < 12 ? 'AM' : 'PM'}`;
}

/** Null without a deadline or on a done task. `hot` from two days before. */
export function dueText(
  t: { deadline: Day | null; done: boolean },
  today: Day,
): { text: string; hot: boolean } | null {
  if (t.done || t.deadline === null) return null;
  const left = daysBetween(today, t.deadline);
  if (left < 0) return { text: `Overdue since ${shortDate(t.deadline)}`, hot: true };
  if (left === 0) return { text: 'Due today', hot: true };
  const weekday = SHORT_DAY_NAMES[weekdayOf(t.deadline)] ?? '';
  return { text: `Due ${weekday} ${shortDate(t.deadline)}`, hot: left <= 2 };
}

/** The character's lines (LLD §1.5). */
export const characterLines = {
  nothing_done: { line: 'We have all day. Technically.', shortLine: 'We have all day.' },
  started: (done: number) => ({
    line: `${numberWord(done)} down. I barely moved.`,
    shortLine: 'I barely moved.',
  }),
  over_halfway: (done: number) => ({
    line: `${numberWord(done)} done. Smooth work.`,
    shortLine: 'Smooth work.',
  }),
  nearly_there: { line: "One to go. Don't stop now.", shortLine: 'One to go.' },
  all_done: { line: 'All clear. Enjoy your evening.', shortLine: 'All clear.' },
  given_up: { line: "That's enough for today.", shortLine: "That's enough for today." },
  nothingPlanned: (day: Day) => `Nothing planned for ${dayName(day)}.`,
  tooMany: "That's a lot for one day. Move something?",
};

export const lateLine = (title: string): string => `“${title}” is still waiting.`;
export const HIDDEN_LATE_LINE = 'One task is still waiting.';

/** What a move to `day` says, when the day then holds `total` tasks. */
export const movedLine = (day: Day, total: number, limit: number): string =>
  total > limit
    ? `Moved. ${dayName(day)} now has ${total} ${tasksWord(total)}`
    : `Moved to ${dayName(day)}`;

export const reminderText = "It's time. Future you says thanks.";

/** Used until the pun labels of LLD §2 arrive: the approved label, else the default. */
export function buttonLabels(plain: boolean, own: Labels) {
  const snooze = 'Snooze for 1h';
  const tomorrow = 'Move to tomorrow';
  if (plain) return { done: 'Done', snooze, tomorrow };
  return {
    done: own.done || 'Done and dusted',
    snooze: own.snooze || snooze,
    tomorrow: own.tomorrow || tomorrow,
  };
}

export function morningText(count: number, first: string | undefined, due: number) {
  if (first === undefined) {
    return { title: 'Nothing planned today', text: 'Pick something small from your backlog.' };
  }
  const dueToday = due > 0 ? `. ${due} due today` : '';
  return { title: `${count} ${tasksWord(count)} today`, text: `First: ${first}${dueToday}` };
}

export function eveningText(open: number, nextDay: Day) {
  const plan = `plan ${dayName(nextDay)}`;
  return open === 0
    ? { title: 'All done', text: `Plan ${dayName(nextDay)}` }
    : { title: `${open} ${tasksWord(open)} left`, text: `Decide where they go and ${plan}` };
}

/** Saved on the phone, but the publish was not accepted. It is repeated on return to the app. */
export const notAcceptedText = {
  reminder: "Saved, but the reminder isn't set. Leave the app and open it again to retry.",
  sound: "Saved, but reminders don't use this sound yet. Leave the app and open it again to retry.",
};

export const saveFailedText = "That didn't save. Try again.";
export const startFailedText = 'The app could not start.';

export const soundProblemText = {
  too_large: 'That file is too large. Choose one under 2 MB.',
  not_audio: "That sound can't be played. Choose another.",
  too_long: 'That sound is too long. Choose one of 10 seconds or less.',
};
