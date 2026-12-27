/** Between an `outbox` row and an entry. Rows are checked before they get a domain type. */
import type { SqlValue } from '../../ports/sql';
import type { OutboxEntry, OutboxOp, OutboxState } from '../../ports/store';
import type { QueuedEntry } from './outboxMerge';
import { int, optional, parsed, text, type Row } from './rowFields';

const op = parsed((value): OutboxOp | null =>
  value === 'create' || value === 'update' || value === 'trash' ? value : null,
);
const state = parsed((value): OutboxState | null =>
  value === 'ready' || value === 'sending' || value === 'uncertain' || value === 'failed'
    ? value
    : null,
);

export function toEntry(row: Row): OutboxEntry {
  return {
    seq: int(row, 'seq'),
    taskId: text(row, 'task_id'),
    pageId: optional(row, 'page_id', text),
    op: op(row, 'op'),
    rev: int(row, 'rev'),
    full: int(row, 'full') === 1,
    changedAt: int(row, 'changed_at'),
    state: state(row, 'state'),
    sentAt: optional(row, 'sent_at', int),
    attempts: int(row, 'attempts'),
    nextTryAt: optional(row, 'next_try_at', int),
    error: optional(row, 'error', text),
    sentTitle: optional(row, 'sent_title', text),
  };
}

const toColumns = (e: QueuedEntry): Record<string, SqlValue> => ({
  task_id: e.taskId,
  page_id: e.pageId,
  op: e.op,
  rev: e.rev,
  full: Number(e.full),
  changed_at: e.changedAt,
  state: e.state,
  sent_at: e.sentAt,
  attempts: e.attempts,
  next_try_at: e.nextTryAt,
  error: e.error,
  sent_title: e.sentTitle,
});

/** Adds the task's row, or writes over it in place so that it keeps its `seq`. */
export function upsertEntry(e: QueuedEntry): { sql: string; args: SqlValue[] } {
  const columns = toColumns(e);
  const names = Object.keys(columns);
  const marks = names.map(() => '?').join(', ');
  const updates = names.map((name) => `${name} = excluded.${name}`).join(', ');
  return {
    sql: `INSERT INTO outbox (${names.join(', ')}) VALUES (${marks})
      ON CONFLICT (task_id) DO UPDATE SET ${updates}`,
    args: Object.values(columns),
  };
}

export function updateEntry(e: QueuedEntry): { sql: string; args: SqlValue[] } {
  const columns = toColumns(e);
  const updates = Object.keys(columns)
    .map((name) => `${name} = ?`)
    .join(', ');
  return {
    sql: `UPDATE outbox SET ${updates} WHERE task_id = ?`,
    args: [...Object.values(columns), e.taskId],
  };
}
