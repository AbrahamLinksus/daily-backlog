/** Between the Notion database's columns and a task (LLD §5.2, "Column mapping"). */
import { parseClock24, parseDay, wallClock, type Clock24, type Day } from '../dates';
import { notesOf, titleOf, type Source, type Task } from '../task';

/** A row's raw values as Notion holds them; null = an empty date, '' = empty text or select. */
export interface RemoteFields {
  title: string;
  /** The start of the date as Notion wrote it; an end date is left out. */
  day: string | null;
  deadline: string | null;
  done: boolean;
  doneOn: string | null;
  notes: string;
  source: string;
  plainLabels: boolean;
  doneLabel: string;
  snoozeLabel: string;
  tomorrowLabel: string;
  pickLabel: string;
}

export interface RemoteTask {
  pageId: string;
  createdMs: number;
  editedMs: number;
  fields: RemoteFields;
}

export type Column = keyof RemoteFields;

export interface ColumnSpec {
  name: string;
  type: 'title' | 'date' | 'checkbox' | 'rich_text' | 'select';
  sent: 'always' | 'on_create' | 'never';
}

export const COLUMNS: Readonly<Record<Column, ColumnSpec>> = {
  title: { name: 'Name', type: 'title', sent: 'always' },
  day: { name: 'Day', type: 'date', sent: 'always' },
  deadline: { name: 'Deadline', type: 'date', sent: 'always' },
  done: { name: 'Done', type: 'checkbox', sent: 'always' },
  doneOn: { name: 'Done on', type: 'date', sent: 'always' },
  notes: { name: 'Notes', type: 'rich_text', sent: 'always' },
  source: { name: 'Source', type: 'select', sent: 'on_create' },
  plainLabels: { name: 'Plain labels', type: 'checkbox', sent: 'never' },
  doneLabel: { name: 'Done label', type: 'rich_text', sent: 'never' },
  snoozeLabel: { name: 'Snooze label', type: 'rich_text', sent: 'never' },
  tomorrowLabel: { name: 'Tomorrow label', type: 'rich_text', sent: 'never' },
  pickLabel: { name: 'Pick label', type: 'rich_text', sent: 'never' },
};

/** The name of the first column that is missing or has another type. */
export function wrongColumn(schema: Readonly<Record<string, string>>): string | undefined {
  return Object.values(COLUMNS).find(({ name, type }) => schema[name] !== type)?.name;
}

/** The task's values that come from Notion. */
export type NotionValues = Pick<
  Task,
  | 'title'
  | 'day'
  | 'time'
  | 'deadline'
  | 'done'
  | 'doneOn'
  | 'notes'
  | 'source'
  | 'plainLabels'
  | 'labels'
>;

/** The row as last agreed with Notion, and the day and time the phone had for it then. */
export interface Agreed {
  fields: RemoteFields;
  day: Day | null;
  time: Clock24 | null;
}

/** The day and clock time the phone's zone shows at a moment. */
export type ZoneClock = typeof wallClock;

const MINUTE_MS = 60_000;
const DATE_LENGTH = 10;
const OFFSET = /(Z|[+-]\d{2}:\d{2})$/;

const readDate = (raw: string | null): Day | null =>
  raw === null ? null : parseDay(raw.slice(0, DATE_LENGTH));

const readTitle = (raw: string): string => titleOf(raw) ?? '';

const readSource = (raw: string): Source => (raw === 'Chat' || raw === 'App' ? raw : 'Notion');

/** Seconds are dropped. A time written without an offset is already a wall time. */
function readWhen(raw: string | null, zone: ZoneClock): Pick<Task, 'day' | 'time'> {
  const day = readDate(raw);
  if (raw === null || day === null || raw.length === DATE_LENGTH) return { day, time: null };
  const ms = OFFSET.test(raw) ? Date.parse(raw) : Number.NaN;
  if (!Number.isNaN(ms)) return zone(ms);
  return { day, time: parseClock24(raw.slice(DATE_LENGTH + 1, DATE_LENGTH + 6)) };
}

/** While Notion's Day text is the agreed one, day and time stay: travel does not move a task. */
export function readFields(f: RemoteFields, agreed: Agreed | null, zone: ZoneClock): NotionValues {
  const when =
    agreed !== null && agreed.fields.day === f.day
      ? { day: agreed.day, time: agreed.time }
      : readWhen(f.day, zone);
  return {
    ...when,
    title: readTitle(f.title),
    deadline: readDate(f.deadline),
    done: f.done,
    doneOn: readDate(f.doneOn),
    notes: notesOf(f.notes),
    source: readSource(f.source),
    plainLabels: f.plainLabels,
    labels: {
      done: f.doneLabel,
      snooze: f.snoozeLabel,
      tomorrow: f.tomorrowLabel,
      pick: f.pickLabel,
    },
  };
}

const offsetAt = (ms: number, zone: ZoneClock): number => {
  const { day, time } = zone(ms);
  const whole = ms - (ms % MINUTE_MS);
  return (Date.parse(`${day}T${time}:00Z`) - whole) / MINUTE_MS;
};

/**
 * `YYYY-MM-DDTHH:MM:00` with the phone's offset. A repeated time takes its first pass and a
 * skipped one the offset from before the change, as `epochOf` reads them.
 */
function timed(day: Day, time: Clock24, zone: ZoneClock): string {
  const asUtc = Date.parse(`${day}T${time}:00Z`);
  const around = [-1, 1].map((side) => offsetAt(asUtc + side * 86_400_000, zone));
  const fits = around.find((o) => offsetAt(asUtc - o * MINUTE_MS, zone) === o);
  const offset = fits ?? around[0] ?? 0;
  const part = (n: number): string => String(n).padStart(2, '0');
  const size = Math.abs(offset);
  const sign = offset < 0 ? '-' : '+';
  return `${day}T${time}:00${sign}${part(Math.floor(size / 60))}:${part(size % 60)}`;
}

function writeDay(task: Task, agreed: Agreed | null, zone: ZoneClock): string | null {
  if (agreed !== null && task.day === agreed.day && task.time === agreed.time) {
    return agreed.fields.day;
  }
  if (task.day === null || task.time === null) return task.day;
  return timed(task.day, task.time, zone);
}

/** The agreed raw text stays while the task still says what was read from it. */
const keep = <T>(value: T, raw: T | undefined, read: (raw: T) => unknown): T =>
  raw !== undefined && read(raw) === value ? raw : value;

type FromNotion = 'source' | 'plainLabels' | LabelColumn;
type LabelColumn = 'doneLabel' | 'snoozeLabel' | 'tomorrowLabel' | 'pickLabel';

const fromNotion = (base: RemoteFields): Pick<RemoteFields, FromNotion> => ({
  source: base.source,
  plainLabels: base.plainLabels,
  doneLabel: base.doneLabel,
  snoozeLabel: base.snoozeLabel,
  tomorrowLabel: base.tomorrowLabel,
  pickLabel: base.pickLabel,
});

/** A row that Notion has never had. */
const newRow = (task: Task): Pick<RemoteFields, FromNotion> => ({
  source: 'App',
  plainLabels: task.plainLabels,
  doneLabel: task.labels.done,
  snoozeLabel: task.labels.snooze,
  tomorrowLabel: task.labels.tomorrow,
  pickLabel: task.labels.pick,
});

/**
 * The task as a row. A value the phone did not edit keeps Notion's own text, so a cut title, long
 * notes or a foreign zone are never written back. The five never-sent columns are the agreed ones.
 */
export function toFields(task: Task, agreed: Agreed | null, zone: ZoneClock): RemoteFields {
  const base = agreed?.fields;
  return {
    title: keep(task.title, base?.title, readTitle),
    day: writeDay(task, agreed, zone),
    deadline: keep<string | null>(task.deadline, base?.deadline, readDate),
    done: task.done,
    doneOn: keep<string | null>(task.doneOn, base?.doneOn, readDate),
    notes: keep(task.notes, base?.notes, notesOf),
    ...(base ? fromNotion(base) : newRow(task)),
  };
}

/** As `toFields`, with every column from the task: the row a restore sends (`outbox.full`). */
export function toFullFields(task: Task, agreed: Agreed | null, zone: ZoneClock): RemoteFields {
  return {
    ...toFields(task, agreed, zone),
    ...newRow(task),
    source: task.source === 'Notion' ? '' : task.source,
  };
}
