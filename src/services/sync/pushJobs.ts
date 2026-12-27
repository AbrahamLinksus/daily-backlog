/**
 * What goes into one request, decided in the transaction that marks the change as being sent, so
 * that the columns and the change's `rev` belong together.
 */
import { wallClock, type Clock24, type Day } from '../../domain/dates';
import {
  COLUMNS,
  toFields,
  toFullFields,
  type Column,
  type RemoteFields,
} from '../../domain/sync/mapping';
import { changedColumns } from '../../domain/sync/reconcile';
import type { RemotePage } from '../../ports/notion';
import type { OutboxEntry, OutboxOp, StoredTask, TaskTx } from '../../ports/store';
import { applyRow, logUnreadable, NOTHING_AGREED, type RowContext } from './rows';

export interface Job {
  op: OutboxOp;
  taskId: string;
  /** null for a create. */
  pageId: string | null;
  rev: number;
  full: boolean;
  columns: Partial<RemoteFields>;
  /** What the phone showed when the columns were made (D-86). */
  day: Day | null;
  time: Clock24 | null;
}

/** 'again': the change is another one by now. 'no_columns': the page lacks the columns. */
export type Prepared = Job | 'again' | 'no_columns' | null;

export interface JobContext extends RowContext {
  dataSourceId: string;
  now: number;
}

const only = (fields: RemoteFields, columns: Column[]): Partial<RemoteFields> =>
  Object.fromEntries(columns.map((column) => [column, fields[column]]));

const ALL = Object.keys(COLUMNS) as Column[];
const CREATED = ALL.filter((column) => COLUMNS[column].sent !== 'never');
const UPDATED = ALL.filter((column) => COLUMNS[column].sent === 'always');

/** The page is not the sync's to write into: gone, or moved to another database. */
export const isGone = (page: RemotePage | 'not_found', ds: string): boolean =>
  page === 'not_found' || page.dataSourceId !== ds;

async function mark(tx: TaskTx, entry: OutboxEntry, job: Job, now: number): Promise<Job> {
  const { op, pageId } = job;
  const sentTitle = op === 'create' ? (job.columns.title ?? null) : null;
  await tx.outbox.update({ ...entry, op, pageId, state: 'sending', sentAt: now, sentTitle });
  return job;
}

const jobOf = (entry: OutboxEntry, task: StoredTask) => ({
  taskId: task.id,
  rev: entry.rev,
  full: entry.full,
  day: task.day,
  time: task.time,
});

/**
 * A create, also for a restored task whose page is gone or moved (D-87): the old page is forgotten
 * here, or an edit made meanwhile would turn the change back into an update of it.
 */
async function startCreate(tx: TaskTx, entry: OutboxEntry, task: StoredTask, now: number) {
  if (task.notionPageId !== null) {
    await tx.put({ ...task, notionPageId: null });
    await tx.sync.setRecord(task.id, NOTHING_AGREED);
  }
  // "App" always, so that `findCreated` can find it; a restored source follows in an update.
  const columns: Partial<RemoteFields> = entry.full
    ? { ...toFullFields(task, null, wallClock), source: 'App' }
    : only(toFields(task, null, wallClock), CREATED);
  return mark(tx, entry, { ...jobOf(entry, task), op: 'create', pageId: null, columns }, now);
}

/** An ordinary change sends what differs from the agreed row; a restored one all 12 columns. */
async function startUpdate(tx: TaskTx, entry: OutboxEntry, task: StoredTask, now: number) {
  const base = entry.full ? null : ((await tx.sync.record(task.id))?.base ?? null);
  const fields = entry.full ? toFullFields(task, null, wallClock) : toFields(task, base, wallClock);
  const columns = entry.full
    ? fields
    : only(fields, base ? changedColumns(base.fields, fields) : UPDATED);
  if (Object.keys(columns).length === 0) {
    await tx.outbox.remove(task.id);
    return null;
  }
  const job: Job = { ...jobOf(entry, task), op: 'update', pageId: task.notionPageId, columns };
  return mark(tx, entry, job, now);
}

/** An unreadable record holds an ordinary change back; a restored one needs none (D-87). */
async function held(tx: TaskTx, taskId: string, ctx: JobContext) {
  const entry = await tx.outbox.get(taskId);
  const task = await tx.get(taskId);
  if (!entry || !task) return null;
  if (!entry.full && !(await tx.sync.record(taskId))) {
    logUnreadable(ctx.logger, taskId);
    return null;
  }
  return { entry, task };
}

export async function createJob(tx: TaskTx, taskId: string, ctx: JobContext): Promise<Job | null> {
  const found = await held(tx, taskId, ctx);
  if (!found || found.entry.op !== 'create') return null;
  return startCreate(tx, found.entry, found.task, ctx.now);
}

/**
 * `page` was read just before: the newer edit is decided first (LLD §5.3 A). The send part never
 * removes a task from the phone: a page in the trash, gone or moved is left to the next read.
 */
export async function updateJob(
  tx: TaskTx,
  taskId: string,
  page: RemotePage | 'not_found',
  ctx: JobContext,
): Promise<Prepared> {
  const found = await held(tx, taskId, ctx);
  if (!found) return null;
  const { entry, task } = found;
  if (entry.op !== 'update') return 'again';
  if (page === 'not_found' || isGone(page, ctx.dataSourceId)) {
    return entry.full ? startCreate(tx, entry, task, ctx.now) : null;
  }
  if (page.inTrash) return entry.full ? startUpdate(tx, entry, task, ctx.now) : null;
  if (page.row === null) return 'no_columns';
  await applyRow(tx, page.row, found, ctx);
  const after = await held(tx, taskId, ctx);
  return after ? startUpdate(tx, after.entry, after.task, ctx.now) : null;
}

export async function trashJob(
  tx: TaskTx,
  taskId: string,
  gone: boolean,
  now: number,
): Promise<Job | 'again' | null> {
  const entry = await tx.outbox.get(taskId);
  if (!entry) return null;
  if (entry.op !== 'trash') return 'again';
  if (gone) {
    await tx.outbox.remove(taskId);
    return null;
  }
  const { pageId, rev, full } = entry;
  const job: Job = {
    ...{ taskId, pageId, rev, full },
    ...{ op: 'trash', columns: {}, day: null, time: null },
  };
  return mark(tx, entry, job, now);
}
