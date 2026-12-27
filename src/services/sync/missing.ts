/** Linked tasks that a complete read did not give: deleted, moved or just old (LLD §5.3 B). */
import { wallClock, type Day } from '../../domain/dates';
import {
  NoAccessError,
  NotionBusyError,
  NotionError,
  NotionOfflineError,
} from '../../domain/errors';
import type { RemoteTask } from '../../domain/sync/mapping';
import type { ClockPort } from '../../ports/clock';
import type { Logger } from '../../ports/logger';
import type { NotionApi, RemotePage } from '../../ports/notion';
import type { OutboxEntry, StoredTask, SyncRecord, TaskTx } from '../../ports/store';
import { errorCode } from '../errorCode';
import { applyRow, isRestore, logUnreadable, type RowContext } from './rows';

const MOST_CHECKS = 20;
/** A second 404 counts only this long after the first. */
const GONE_AFTER_MS = 60_000;
/**
 * After this long no further page is asked about. Every check so starts well inside the lease,
 * which was renewed just before the first.
 */
const CHECK_TIME_MS = 60_000;

export interface Missing {
  taskId: string;
  pageId: string;
  missingSince: number | null;
}

/** 'left': no request is needed, the task is done and past the range. */
export interface Checked extends Pick<Missing, 'taskId' | 'pageId'> {
  answer: RemotePage | 'not_found' | 'left';
}

export interface ReadRange extends RowContext {
  dataSourceId: string;
  /** The first day of the done tasks that are read. */
  since: Day;
  now: number;
}

/** Done, past the range and nothing unsent: it left the range, nobody deleted it. */
export const leftRange = (task: StoredTask, entry: OutboxEntry | null, since: Day): boolean =>
  entry === null && task.done && task.doneOn !== null && task.doneOn < since;

/** The same of a row; without a "Done on" the day of its last edit counts, as in the query. */
function rowLeftRange(row: RemoteTask, since: Day): boolean {
  const { done, doneOn } = row.fields;
  return done && (doneOn ?? wallClock(row.editedMs).day).slice(0, 10) < since;
}

/**
 * Those noted as 404 come first, so that the limit of checks does not hold them back. Pages in
 * `failed` come last, in its order: one that always times out must not use up every sync.
 */
export async function missingTasks(
  tx: TaskTx,
  seen: Set<string>,
  since: Day,
  { logger, failed }: { logger: RowContext['logger']; failed: ReadonlySet<string> },
) {
  const entries = new Map((await tx.outbox.all()).map((entry) => [entry.taskId, entry]));
  const left: Checked[] = [];
  const toAsk: Missing[] = [];
  for (const task of await tx.all()) {
    const pageId = task.notionPageId;
    const entry = entries.get(task.id) ?? null;
    if (pageId === null || seen.has(pageId) || isRestore(entry)) continue;
    const record = await tx.sync.record(task.id);
    const found = { taskId: task.id, pageId };
    if (!record) logUnreadable(logger, task.id);
    else if (leftRange(task, entry, since)) left.push({ ...found, answer: 'left' });
    else toAsk.push({ ...found, missingSince: record.missingSince });
  }
  const late = [...failed];
  toAsk.sort(
    (a, b) =>
      late.indexOf(a.pageId) - late.indexOf(b.pageId) ||
      (a.missingSince ?? Infinity) - (b.missingSince ?? Infinity),
  );
  return { left, toAsk: toAsk.slice(0, MOST_CHECKS) };
}

export interface Answers {
  checked: Checked[];
  /** Why the asking ended early; the answers before it still count. */
  stopped: NotionError | null;
}

/**
 * A key problem is thrown, so that nothing is removed. Busy and offline end the asking; any other
 * failure leaves that one page for the next sync.
 */
export async function askPages(
  d: { notion: NotionApi; logger: Logger; clock: ClockPort; failed: Set<string> },
  toAsk: Missing[],
): Promise<Answers> {
  const checked: Checked[] = [];
  const started = d.clock.now().ms;
  for (const { taskId, pageId } of toAsk) {
    // Those not asked about stay as they are and wait for the next sync.
    if (Math.abs(d.clock.now().ms - started) >= CHECK_TIME_MS) break;
    try {
      checked.push({ taskId, pageId, answer: await d.notion.getPage(pageId) });
      d.failed.delete(pageId);
    } catch (error) {
      if (error instanceof NoAccessError || !(error instanceof NotionError)) throw error;
      if (error instanceof NotionBusyError || error instanceof NotionOfflineError) {
        return { checked, stopped: error };
      }
      // Deleted first, so that it moves to the end.
      d.failed.delete(pageId);
      d.failed.add(pageId);
      d.logger.log('sync.check_failed', { id: taskId, code: errorCode(error) });
    }
  }
  return { checked, stopped: null };
}

async function drop(tx: TaskTx, taskId: string): Promise<void> {
  await tx.remove(taskId);
  await tx.outbox.remove(taskId);
}

interface Kept {
  task: StoredTask;
  entry: OutboxEntry | null;
  record: SyncRecord;
}

/** The first 404 is noted; only a later one, at least 60 s on, removes the task. */
async function notFound(tx: TaskTx, { task, record }: Kept, now: number): Promise<void> {
  const first = record.missingSince;
  // A note from a clock that ran ahead starts again.
  if (first === null || first > now) {
    await tx.sync.setRecord(task.id, { ...record, missingSince: now });
  } else if (now - first >= GONE_AFTER_MS) {
    await drop(tx, task.id);
  }
}

async function found(
  tx: TaskTx,
  { task, entry, record }: Kept,
  page: RemotePage,
  range: ReadRange,
): Promise<void> {
  if (page.inTrash || page.dataSourceId !== range.dataSourceId) return drop(tx, task.id);
  if (page.row === null) return tx.sync.setRecord(task.id, { ...record, missingSince: null });
  if (entry === null && rowLeftRange(page.row, range.since)) return drop(tx, task.id);
  return applyRow(tx, page.row, { task, entry }, range);
}

/** Judged by the task as it is now: it may have changed while Notion was asked. */
export async function applyAnswer(tx: TaskTx, one: Checked, range: ReadRange): Promise<void> {
  const task = await tx.get(one.taskId);
  if (!task || task.notionPageId !== one.pageId) return;
  const entry = await tx.outbox.get(task.id);
  const record = await tx.sync.record(task.id);
  if (isRestore(entry) || !record) return;
  if (one.answer === 'left') {
    if (leftRange(task, entry, range.since)) await drop(tx, task.id);
  } else if (one.answer === 'not_found') {
    await notFound(tx, { task, entry, record }, range.now);
  } else {
    await found(tx, { task, entry, record }, one.answer, range);
  }
}
