/** The daily backup file: its name, what it holds and how it is read back (LLD §10.1, §10.2). */
import { addDays, parseClock24, parseDay, type Day, type Now } from '../dates';
import type { Settings } from '../settings';
import type { Labels, Task } from '../task';

/** All of a task's fields except base and sync data. */
export type BackupTask = Task;

export type BackupSettings = Pick<
  Settings,
  'morning' | 'evening' | 'remindersOn' | 'hideNamesOnWidget' | 'characterSoundsOn'
>;

export interface BackupFile {
  app: 'daily-backlog';
  format: 1;
  createdAt: number;
  day: Day;
  /** Done tasks from before this day are not in the file. */
  doneSince: Day;
  tasks: BackupTask[];
  settings: BackupSettings;
}

/** How long done tasks stay on the phone (SPEC §6, Retention). */
const DONE_RANGE_DAYS = 30;

export const backupName = (day: Day): string => `backlog-${day}.json`;

const NAME = /^backlog-(\d{4}-\d{2}-\d{2})\.json$/;

/** The day in a daily file's name; null for any other name. */
export function backupDay(name: string): Day | null {
  const day = NAME.exec(name)?.[1];
  return day === undefined ? null : parseDay(day);
}

type Check = (value: unknown) => boolean;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText: Check = (value) => typeof value === 'string';
const isId: Check = (value) => typeof value === 'string' && value !== '';
const isFlag: Check = (value) => typeof value === 'boolean';
const isNumber: Check = (value) => Number.isFinite(value);
const isDay: Check = (value) => typeof value === 'string' && parseDay(value) !== null;
const isClock: Check = (value) => typeof value === 'string' && parseClock24(value) !== null;
const isSource: Check = (value) => value === 'Chat' || value === 'App' || value === 'Notion';
const orNull =
  (check: Check): Check =>
  (value) =>
    value === null || check(value);

/** The members something must have, each with its check. */
type Shape<T> = Record<keyof T, Check>;

function fits<T>(value: unknown, shape: Shape<T>): value is T {
  return isObject(value) && Object.entries<Check>(shape).every(([key, ok]) => ok(value[key]));
}

const LABELS: Shape<Labels> = { done: isText, snooze: isText, tomorrow: isText, pick: isText };

const TASK: Shape<BackupTask> = {
  id: isId,
  notionPageId: orNull(isText),
  title: isText,
  day: orNull(isDay),
  time: orNull(isClock),
  deadline: orNull(isDay),
  done: isFlag,
  doneOn: orNull(isDay),
  notes: isText,
  source: isSource,
  plainLabels: isFlag,
  labels: (value) => fits(value, LABELS),
  createdAt: isNumber,
  snoozedUntil: orNull(isNumber),
};

const SETTINGS: Shape<BackupSettings> = {
  morning: isClock,
  evening: isClock,
  remindersOn: isFlag,
  hideNamesOnWidget: isFlag,
  characterSoundsOn: isFlag,
};

const isTask = (value: unknown): value is BackupTask => fits(value, TASK);

const unique = (values: string[]): boolean => new Set(values).size === values.length;

/** The app never writes an id or a Notion page twice; a restore could not save such a file. */
const isTaskList: Check = (value) =>
  Array.isArray(value) &&
  value.every(isTask) &&
  unique(value.map((task) => task.id)) &&
  unique(value.flatMap((task) => task.notionPageId ?? []));

const FILE: Shape<BackupFile> = {
  app: (value) => value === 'daily-backlog',
  format: (value) => value === 1,
  createdAt: isNumber,
  day: isDay,
  doneSince: isDay,
  tasks: isTaskList,
  settings: (value) => fits(value, SETTINGS),
};

/** The listed members and no others, so no sync data or other setting reaches a file or the app. */
export const taskMembers = (task: BackupTask): BackupTask => ({
  id: task.id,
  notionPageId: task.notionPageId,
  title: task.title,
  day: task.day,
  time: task.time,
  deadline: task.deadline,
  done: task.done,
  doneOn: task.doneOn,
  notes: task.notes,
  source: task.source,
  plainLabels: task.plainLabels,
  labels: {
    done: task.labels.done,
    snooze: task.labels.snooze,
    tomorrow: task.labels.tomorrow,
    pick: task.labels.pick,
  },
  createdAt: task.createdAt,
  snoozedUntil: task.snoozedUntil,
});

const settingMembers = (settings: BackupSettings): BackupSettings => ({
  morning: settings.morning,
  evening: settings.evening,
  remindersOn: settings.remindersOn,
  hideNamesOnWidget: settings.hideNamesOnWidget,
  characterSoundsOn: settings.characterSoundsOn,
});

/**
 * A done task from before the range is left out; Notion keeps it. Open with the owner: whether one
 * that was never sent to Notion belongs in the file. This is the one place to change.
 */
const inRange = (task: Task, doneSince: Day): boolean =>
  !task.done || task.doneOn === null || task.doneOn >= doneSince;

/** The first day of the daily file's done tasks. */
export const rangeStart = (today: Day): Day => addDays(today, -DONE_RANGE_DAYS);

/** Values are not checked here: one the reader refuses then fails the whole backup. */
export function buildBackup(
  tasks: Task[],
  settings: BackupSettings,
  now: Now,
  doneSince: Day = rangeStart(now.day),
): BackupFile {
  return {
    app: 'daily-backlog',
    format: 1,
    createdAt: now.ms,
    day: now.day,
    doneSince,
    tasks: tasks.filter((task) => inRange(task, doneSince)).map(taskMembers),
    settings: settingMembers(settings),
  };
}

export const serializeBackup = (file: BackupFile): string => JSON.stringify(file);

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** A file of this app in a format this version does not know: not one to overwrite. */
export function isOtherFormat(text: string): boolean {
  const value = parseJson(text);
  return isObject(value) && value.app === 'daily-backlog' && value.format !== 1;
}

/** The whole file, checked; null if it is not a complete backup of this app. */
export function parseBackup(text: string): BackupFile | null {
  const file = parseJson(text);
  if (!fits(file, FILE)) return null;
  return {
    app: file.app,
    format: file.format,
    createdAt: file.createdAt,
    day: file.day,
    doneSince: file.doneSince,
    tasks: file.tasks.map(taskMembers),
    settings: settingMembers(file.settings),
  };
}
