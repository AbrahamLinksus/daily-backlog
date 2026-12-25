/** Reminder types and the plan of what the phone should hold (LLD §6.1, §6.2). */
import {
  addDays,
  DAY_LENGTH_MS,
  daysBetween,
  minutesOfDay,
  startOfToday,
  wallClock,
  type Clock24,
  type Day,
  type Now,
} from './dates';
import { labelsFor } from './labels';
import { compareRank, leftoversUpTo, tasksOn } from './rank';
import type { Settings } from './settings';
import type { Task } from './task';
import { eveningText, morningText, reminderText } from './text';
import { testReminderText } from './textReminders';

/** `wall` is 'YYYY-MM-DDTHH:MM' in the phone's zone. */
export type AlarmWhen = { wall: string } | { epochMs: number };

export interface AlarmPlan {
  id: string;
  kind: 'task' | 'snooze' | 'morning' | 'evening' | 'test';
  taskId: string | null;
  when: AlarmWhen;
  title: string;
  text: string;
  openUrl: string;
  buttons: { done: string; snooze: string; tomorrow: string } | null;
  /** Used by the Tomorrow button. */
  taskTime: Clock24 | null;
}

export interface ReminderStatus {
  notifications: boolean;
  channelOn: boolean;
  exactAlarms: boolean;
  batteryUnrestricted: boolean;
}

/** What became of the task whose reminder was tapped (D-61). */
export type TappedTask = 'open' | 'done' | 'gone';

export const ALARM_LIMIT = 400;
/** How long a snooze lasts, always. So a snooze was set that long before it rings. */
export const SNOOZE_MS = 3_600_000;
const TEST_DELAY_MS = 10_000;
const SUMMARY_DAYS = 14;
const TODAY_URL = 'dailybacklog://today';
const REVIEW_URL = 'dailybacklog://review?day=';

/** The same ids Kotlin builds (tests/fixtures/shared/alarm-ids.json). */
export const taskAlarmId = (taskId: string, wall: string): string => `task:${taskId}:${wall}`;
export const snoozeAlarmId = (taskId: string, epochMs: number): string =>
  `snooze:${taskId}:${epochMs}`;

/** Where a task's reminder leads: Today, naming the task by id and never by title (D-61). */
export const taskLink = (taskId: string): string =>
  `${TODAY_URL}?task=${encodeURIComponent(taskId)}`;

/** The reminder the setup screen sends, 10 seconds ahead. It names no task. */
export function testAlarm(now: Now): AlarmPlan {
  const noOwnLabels = { done: '', snooze: '', tomorrow: '', pick: '' };
  const { done, snooze, tomorrow } = labelsFor({
    title: '',
    plainLabels: false,
    labels: noOwnLabels,
  });
  return {
    id: 'test',
    kind: 'test',
    taskId: null,
    when: { epochMs: now.ms + TEST_DELAY_MS },
    ...testReminderText,
    openUrl: TODAY_URL,
    buttons: { done, snooze, tomorrow },
    taskTime: null,
  };
}

/** A plan with its moment, which is only used to order and cap the list. */
interface Timed {
  at: number;
  plan: AlarmPlan;
}

const wallAt = (day: Day, time: Clock24, now: Now): number =>
  startOfToday(now) + daysBetween(now.day, day) * DAY_LENGTH_MS + minutesOfDay(time) * 60_000;

function reminder(t: Task, kind: 'task' | 'snooze', id: string, when: AlarmWhen): AlarmPlan {
  // Notifications have three buttons: `pick` stays out of the payload.
  const { done, snooze, tomorrow } = labelsFor(t);
  return {
    id,
    kind,
    taskId: t.id,
    when,
    title: t.title,
    text: reminderText,
    openUrl: taskLink(t.id),
    buttons: { done, snooze, tomorrow },
    taskTime: t.time,
  };
}

/**
 * The task's own time, on past days too: Kotlin remembers that an alarm rang only while the plan
 * lists it, and takes down the notification of one that leaves.
 */
function ownReminder(t: Task, now: Now, gaveUpOn: Day | null): Timed[] {
  const { day, time } = t;
  if (day === null || time === null || day === gaveUpOn) return [];
  const wall = `${day}T${time}`;
  const plan = reminder(t, 'task', taskAlarmId(t.id, wall), { wall });
  return [{ at: wallAt(day, time, now), plan }];
}

/**
 * No snooze set on the day called off rings, and none rings on that day (D-60). The phone's zone is
 * asked for each moment, so a night with a clock change counts right.
 */
export function calledOff(snoozedUntil: number, gaveUpOn: Day | null): boolean {
  if (gaveUpOn === null) return false;
  return [snoozedUntil - SNOOZE_MS, snoozedUntil].some((ms) => wallClock(ms).day === gaveUpOn);
}

function snoozeReminder(t: Task, gaveUpOn: Day | null): Timed[] {
  const at = t.snoozedUntil;
  if (at === null || calledOff(at, gaveUpOn)) return [];
  const plan = reminder(t, 'snooze', snoozeAlarmId(t.id, at), { epochMs: at });
  return [{ at, plan }];
}

function summary(
  kind: 'morning' | 'evening',
  day: Day,
  time: Clock24,
  words: { title: string; text: string },
  now: Now,
): Timed {
  const plan: AlarmPlan = {
    id: `${kind}:${day}`,
    kind,
    taskId: null,
    when: { wall: `${day}T${time}` },
    ...words,
    openUrl: kind === 'evening' ? `${REVIEW_URL}${day}` : TODAY_URL,
    buttons: null,
    taskTime: null,
  };
  return { at: wallAt(day, time, now), plan };
}

/** Morning and evening of one day, worded from what is known now. */
function summaries(open: Task[], day: Day, s: Settings, now: Now): Timed[] {
  const planned = tasksOn(open, day);
  const due = planned.filter((t) => t.deadline === day).length;
  const morning = morningText(planned.length, planned[0]?.title, due);
  const evening = eveningText(leftoversUpTo(open, day).length, addDays(day, 1));
  return [
    summary('morning', day, s.morning, morning, now),
    summary('evening', day, s.evening, evening, now),
  ];
}

/** Every coming alarm goes in before any past one; of those, the latest first. */
function capped(all: Timed[], nowMs: number): Timed[] {
  const coming = all.filter((a) => a.at > nowMs).sort((a, b) => a.at - b.at);
  const past = all.filter((a) => a.at <= nowMs).sort((a, b) => b.at - a.at);
  return [...coming, ...past].slice(0, ALARM_LIMIT).sort((a, b) => a.at - b.at);
}

/**
 * Earliest first, 400 at most. Past alarms of open, unmoved tasks stay (LLD §6.2). The day given
 * up stays left out after midnight, so its reminders do not turn up then. Its evening review stays.
 */
export function buildAlarmPlan(tasks: Task[], s: Settings, now: Now): AlarmPlan[] {
  if (!s.remindersOn) return [];
  const open = tasks.filter((t) => !t.done).sort(compareRank);
  const reminders = open.flatMap((t) => [
    ...ownReminder(t, now, s.gaveUpOn),
    ...snoozeReminder(t, s.gaveUpOn),
  ]);
  const days = Array.from({ length: SUMMARY_DAYS }, (_, i) => addDays(now.day, i));
  const all = [...reminders, ...days.flatMap((day) => summaries(open, day, s, now))];
  return capped(all, now.ms).map((timed) => timed.plan);
}
