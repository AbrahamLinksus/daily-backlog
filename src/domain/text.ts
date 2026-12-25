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

/** 'Fri' */
export const shortDayName = (day: Day): string => SHORT_DAY_NAMES[weekdayOf(day)] ?? '';

/** 'Monday 28 Dec' */
export const longDate = (day: Day): string => `${dayName(day)} ${shortDate(day)}`;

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
  return { text: `Due ${shortDayName(t.deadline)} ${shortDate(t.deadline)}`, hot: left <= 2 };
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
  const where = open === 1 ? 'where it goes' : 'where they go';
  return open === 0
    ? { title: 'All done', text: `Plan ${dayName(nextDay)}` }
    : {
        title: `${open} ${tasksWord(open)} left`,
        text: `Decide ${where} and plan ${dayName(nextDay)}`,
      };
}

/** Saved on the phone, but the publish was not accepted. It is repeated on return to the app. */
export const notAcceptedText = {
  reminder: "Saved, but the reminder isn't set. Leave the app and open it again to retry.",
  sound: "Saved, but reminders don't use this sound yet. Leave the app and open it again to retry.",
};

export const saveFailedText = "That didn't save. Try again.";
export const startingText = 'Starting';
export const startFailedText = 'The app could not start.';

export const soundProblemText = {
  too_large: 'That file is too large. Choose one under 2 MB.',
  not_audio: "That sound can't be played. Choose another.",
  too_long: 'That sound is too long. Choose one of 10 seconds or less.',
  pack_full: 'This pack is full. Remove a picture or sound first.',
};

// The M2 screens and toasts. Names of the pun buttons' plain actions are in labels.ts.

const countOf = (count: number): string => `${count} ${tasksWord(count)}`;

/** From this many days ahead a weekday alone could be read as this week's. */
const DATED_FROM = 7;

/** 'Thu 31 Dec' */
const weekdayDate = (day: Day): string => `${shortDayName(day)} ${shortDate(day)}`;

/** From this many days ahead a date could be read as this year's, so the year is added. */
const YEAR_FROM = 365;

/** 'Friday', or 'Thu 31 Dec' from a week ahead. */
const dayRef = (day: Day, today: Day): string =>
  daysBetween(today, day) < DATED_FROM ? dayName(day) : weekdayDate(day);

/** Used by more than one screen or sheet. */
export const commonText = {
  today: 'Today',
  backlog: 'Backlog',
  week: 'Week',
  later: 'Later',
  settings: 'Settings',
  addTask: 'Add task',
  close: 'Close',
  cancel: 'Cancel',
  pickDay: 'Pick a day',
  /** Also the empty time field. */
  noReminder: 'No reminder',
  tryAgain: 'Try again',
};

/** A pun button as read aloud: its plain action, then the task. */
export const spokenAction = (action: string, title: string): string => `${action}, ${title}`;

export const todayText = {
  /** Also the small header. */
  doneCount: (done: number, total: number) => `${done} of ${total} done`,
  dayDoneCount: (day: Day, done: number, total: number) =>
    `${dayName(day)}, ${done} of ${total} done`,
  callItADay: 'Call it a day',
  canWait: (open: number) => `${countOf(open)} can wait.`,
  keepGoing: 'Keep going after all',
  leftOver: (count: number) => `${count} left over`,
  fromEarlier: 'From earlier',
  decide: 'Decide',
  empty: 'Pick something small to start with.',
  pickFromBacklog: 'Pick from backlog',
  review: 'Review the day',
};

export const backlogText = {
  summary: (count: number) => `${countOf(count)} without a day, soonest deadline first`,
  empty: 'Your backlog is empty',
  addFirst: 'Add a task',
};

/** The lines under a task's title. The due text is `dueText`. */
export const taskMetaText = {
  time: (time: Clock24, late: boolean) => `${clockText(time)}${late ? ', late' : ''}`,
  reminderAt: (time: Clock24) => `Reminder at ${clockText(time)}`,
  fromChat: 'Added from chat',
  separator: ' · ',
};

export const weekText = {
  dayTitle: (day: Day, today: Day) => (day === today ? commonText.today : dayName(day)),
  /** The count shows only on a day above the limit. */
  dayNote: (day: Day, total: number, limit: number) =>
    total > limit ? `${shortDate(day)}, ${countOf(total)}` : shortDate(day),
  free: 'Free',
  /** The date on a row in "Later": 'Mon 4 Jan', with the year when it is a year or more ahead. */
  laterDate: (day: Day, today: Day) =>
    daysBetween(today, day) < YEAR_FROM
      ? weekdayDate(day)
      : `${weekdayDate(day)} ${day.slice(0, 4)}`,
};

/** New task, Pick a day and the day picker. */
export const scheduleText = {
  newTask: 'New task',
  titleField: 'What needs doing?',
  titleCounter: (length: number, max: number) => `${length} of ${max}`,
  deadlineField: 'Deadline (optional)',
  noDeadline: 'No deadline',
  clear: 'Clear',
  /** The two "Clear" buttons as read aloud. */
  clearDeadline: 'Clear deadline',
  clearReminder: 'Clear reminder',
  dayLoad: (count: number) => (count === 0 ? weekText.free : countOf(count)),
  calendar: 'Calendar',
  dateField: 'Date',
  chooseDate: 'Choose a date',
  timeField: 'Remind me at (optional)',
  addTo: (day: Day | null, today: Day) => `Add to ${day === null ? 'backlog' : dayRef(day, today)}`,
  chooseDay: 'Choose a day',
  scheduleFor: (day: Day, today: Day) => `Schedule for ${dayRef(day, today)}`,
  dayPassed: 'That day has passed. Pick a later one.',
  timePassed: 'That time has passed. Pick a later one.',
  afterDeadline: (deadline: Day) => `That's after the deadline, ${longDate(deadline)}.`,
  fullDay: (day: Day, total: number, today: Day) =>
    `${dayRef(day, today)} already has ${countOf(total)}`,
  fullDayHint: 'You can add this one too, or choose a lighter day.',
  pickAnotherDay: 'Pick another day',
  addAnyway: 'Add anyway',
};

/** The Task sheet. */
export const taskText = {
  heading: 'Task',
  titleField: 'Title',
  notesField: 'Notes',
  shortenNotes: 'Shorten the notes to save.',
  /** Under Notes, when changed notes are over the limit. */
  notesTooLong: (length: number, max: number) =>
    `${scheduleText.titleCounter(length, max)}. ${taskText.shortenNotes}`,
  noDay: 'No day yet',
  changeDay: 'Change',
  save: 'Save',
  markDone: 'Mark as done',
  markNotDone: 'Mark as not done',
  toBacklog: 'Back to backlog',
  delete: 'Delete task',
};

export const deleteText = {
  title: 'Delete this task?',
  body: (title: string) => `“${title}” will be removed from the app and from Notion.`,
  confirm: 'Delete',
};

/** Asked before a sheet's unsaved text is thrown away (D-59). */
export const discardText = {
  title: 'Discard what you typed?',
  keep: 'Keep writing',
  discard: 'Discard',
};

/** Settings and Character. */
export const characterText = {
  heading: 'Character',
  change: 'Change',
  packList: 'Character pack',
  crewName: 'The Crew',
  loading: 'Loading characters',
  listFailed: "The characters couldn't be loaded.",
  pictureFailed: "A picture couldn't be loaded.",
  switchSlow: "The character hasn't switched yet.",
};

/** What a task action says. A move to another day is `movedLine`. */
export const toastText = {
  added: (day: Day | null, rank: number, total: number, today: Day) =>
    `Added to ${day === null ? 'your backlog' : dayRef(day, today)}, ranked ${rank} of ${total}`,
  scheduled: (day: Day, time: Clock24 | null, today: Day) =>
    `Scheduled for ${dayRef(day, today)}${time === null ? '' : ` at ${clockText(time)}`}`,
  saved: 'Saved',
  notDone: 'Marked as not done',
  toBacklog: 'Back in your backlog',
  /** `label` is the task's snooze button. */
  snoozed: (label: string, time: Clock24) => `${label}. ${taskMetaText.reminderAt(time)}`,
  deleted: 'Deleted',
  calledItADay: "Today's reminders are off. See you at the evening review.",
  keptGoing: 'Reminders are back on',
};
