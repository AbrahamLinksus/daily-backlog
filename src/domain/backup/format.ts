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

/** The members a file may carry, each with its check. Any other member is dropped. */
type Shape<T> = Record<keyof T, Check>;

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
  labels: (value) => pick(value, LABELS) !== null,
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

/** The listed members and no others; null if one is missing or wrong. */
function pick<T>(value: unknown, shape: Shape<T>): T | null {
  if (!isObject(value)) return null;
  const members = Object.entries<Check>(shape);
  if (!members.every(([key, check]) => check(value[key]))) return null;
  return Object.fromEntries(members.map(([key]) => [key, value[key]])) as T;
}

function toBackupTask(value: unknown): BackupTask | null {
  const task = pick(value, TASK);
  const labels = pick(task?.labels, LABELS);
  return task && labels ? { ...task, labels } : null;
}

function toTasks(value: unknown): BackupTask[] | null {
  if (!Array.isArray(value)) return null;
  const tasks = value.map(toBackupTask).filter((task) => task !== null);
  const ids = new Set(tasks.map((task) => task.id));
  return tasks.length === value.length && ids.size === value.length ? tasks : null;
}

const HEADER: Shape<Omit<BackupFile, 'tasks' | 'settings'>> = {
  app: (value) => value === 'daily-backlog',
  format: (value) => value === 1,
  createdAt: isNumber,
  day: isDay,
  doneSince: isDay,
};

/** A done task from before the range is left out; Notion keeps it. */
const inRange = (task: Task, doneSince: Day): boolean =>
  !task.done || task.doneOn === null || task.doneOn >= doneSince;

/** The listed members, unchecked: a value the reader refuses then fails the whole backup. */
const copy = <T extends object>(value: T, shape: Shape<T>): T =>
  Object.fromEntries(Object.keys(shape).map((key) => [key, value[key as keyof T]])) as T;

/** Copies the listed members only, so no sync data or other setting can reach the file. */
export function buildBackup(tasks: Task[], settings: BackupSettings, now: Now): BackupFile {
  const doneSince = addDays(now.day, -DONE_RANGE_DAYS);
  return {
    app: 'daily-backlog',
    format: 1,
    createdAt: now.ms,
    day: now.day,
    doneSince,
    tasks: tasks
      .filter((task) => inRange(task, doneSince))
      .map((task) => ({ ...copy(task, TASK), labels: copy(task.labels, LABELS) })),
    settings: copy<BackupSettings>(settings, SETTINGS),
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

/** The whole file, checked; null if it is not a complete backup of this app. */
export function parseBackup(text: string): BackupFile | null {
  const value = parseJson(text);
  if (!isObject(value)) return null;
  const header = pick(value, HEADER);
  const tasks = toTasks(value.tasks);
  const settings = pick(value.settings, SETTINGS);
  return header && tasks && settings ? { ...header, tasks, settings } : null;
}
