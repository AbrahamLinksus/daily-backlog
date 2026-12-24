/** Between a `tasks` row and a task. Rows are checked before they get a domain type. */
import { parseClock24, parseDay } from '../../domain/dates';
import { StoreDataError } from '../../domain/errors';
import type { Source } from '../../domain/task';
import type { SqlValue } from '../../ports/sql';
import type { StoredTask } from '../../ports/store';

export type Row = Record<string, unknown>;

const bad = (column: string): never => {
  throw new StoreDataError(`Unexpected value in column ${column}.`);
};

function text(row: Row, column: string): string {
  const value = row[column];
  return typeof value === 'string' ? value : bad(column);
}

function int(row: Row, column: string): number {
  const value = row[column];
  return typeof value === 'number' ? value : bad(column);
}

function optional<T>(row: Row, column: string, read: (row: Row, column: string) => T): T | null {
  return row[column] === null ? null : read(row, column);
}

const parsed =
  <T>(parse: (value: string) => T | null) =>
  (row: Row, column: string): T =>
    parse(text(row, column)) ?? bad(column);

const day = parsed(parseDay);
const clock = parsed(parseClock24);
const source = parsed((value): Source | null =>
  value === 'Chat' || value === 'App' || value === 'Notion' ? value : null,
);

export function toTask(row: Row): StoredTask {
  return {
    id: text(row, 'id'),
    notionPageId: optional(row, 'notion_page_id', text),
    title: text(row, 'title'),
    day: optional(row, 'day', day),
    time: optional(row, 'time', clock),
    deadline: optional(row, 'deadline', day),
    done: int(row, 'done') === 1,
    doneOn: optional(row, 'done_on', day),
    notes: text(row, 'notes'),
    source: source(row, 'source'),
    plainLabels: int(row, 'plain_labels') === 1,
    labels: {
      done: text(row, 'label_done'),
      snooze: text(row, 'label_snooze'),
      tomorrow: text(row, 'label_tomorrow'),
      pick: text(row, 'label_pick'),
    },
    createdAt: int(row, 'created_at'),
    changedAt: int(row, 'changed_at'),
    snoozedUntil: optional(row, 'snoozed_until', int),
  };
}

const toColumns = (t: StoredTask): Record<string, SqlValue> => ({
  id: t.id,
  notion_page_id: t.notionPageId,
  title: t.title,
  day: t.day,
  time: t.time,
  deadline: t.deadline,
  done: Number(t.done),
  done_on: t.doneOn,
  notes: t.notes,
  source: t.source,
  plain_labels: Number(t.plainLabels),
  label_done: t.labels.done,
  label_snooze: t.labels.snooze,
  label_tomorrow: t.labels.tomorrow,
  label_pick: t.labels.pick,
  created_at: t.createdAt,
  changed_at: t.changedAt,
  snoozed_until: t.snoozedUntil,
});

/** SQLite's text functions and bindings cut a value at a NUL character, so it is taken out. */
const withoutNul = (value: SqlValue): SqlValue =>
  typeof value === 'string' ? value.replaceAll('\u0000', '') : value;

/** Insert or update by id; columns not listed here are left as they are. */
export function upsertTask(t: StoredTask): { sql: string; args: SqlValue[] } {
  const columns = toColumns(t);
  const names = Object.keys(columns);
  const marks = names.map(() => '?').join(', ');
  const updates = names.map((name) => `${name} = excluded.${name}`).join(', ');
  return {
    sql: `INSERT INTO tasks (${names.join(', ')}) VALUES (${marks})
      ON CONFLICT (id) DO UPDATE SET ${updates}`,
    args: Object.values(columns).map(withoutNul),
  };
}
