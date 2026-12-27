/** What an answer of Notion, or the lack of one, leaves on the phone (LLD §5.3 D). */
import { wallClock } from '../../domain/dates';
import {
  KeyVaultError,
  MissingColumnError,
  NoAccessError,
  NotionBusyError,
  NotionRequestError,
} from '../../domain/errors';
import {
  COLUMNS,
  readFields,
  toFullFields,
  type Agreed,
  type Column,
  type RemoteTask,
} from '../../domain/sync/mapping';
import type { OutboxEntry, OutboxState, StoredTask, TaskTx } from '../../ports/store';
import { errorCode } from '../errorCode';
import type { Job } from './pushJobs';
import { afterStamp, NOTHING_AGREED } from './rows';

/** A search this soon after a create may not find it yet. VERIFY (T-55). */
const SEARCH_LAG_MS = 60_000;

const unsent = (entry: OutboxEntry): OutboxEntry => ({
  ...entry,
  state: 'ready',
  sentAt: null,
  attempts: 0,
  error: null,
  sentTitle: null,
});

/**
 * Our own request stamps the page, and that must not count as a newer edit in Notion than a change
 * the phone made while it was on the way. Judged by time against it are a restored change and a
 * delete, which have no agreed row.
 */
const afterOurs = (entry: OutboxEntry, row: RemoteTask, skewMs: number): number =>
  entry.full || entry.op === 'trash' ? afterStamp(entry.changedAt, row, skewMs) : entry.changedAt;

/**
 * The agreed row after a request: what was sent, as Notion answered it, and otherwise what was
 * agreed before. So an edit made in Notion just before the request is seen by the next read.
 */
function agreedAfter(before: Agreed | null, job: Job, row: RemoteTask): Agreed {
  const { day, time } = job;
  if (!before) return { fields: row.fields, day, time };
  const sent = Object.keys(job.columns) as Column[];
  const answered = Object.fromEntries(sent.map((column) => [column, row.fields[column]]));
  const when = 'day' in job.columns ? { day, time } : { day: before.day, time: before.time };
  return { fields: { ...before.fields, ...answered }, ...when };
}

async function agree(tx: TaskTx, job: Job, row: RemoteTask, before: Agreed | null = null) {
  const base = agreedAfter(before, job, row);
  await tx.sync.setRecord(job.taskId, { base, remoteEditedAt: row.editedMs, missingSince: null });
}

/** True when there is more to send for the task at once. */
export async function created(
  tx: TaskTx,
  job: Job,
  row: RemoteTask,
  skewMs: number,
): Promise<boolean> {
  const entry = await tx.outbox.get(job.taskId);
  if (!entry) return false;
  const { pageId } = row;
  // Deleted on the phone while it was sent: the new page goes to the trash.
  if (entry.op === 'trash') {
    await tx.outbox.update({ ...unsent(entry), pageId, changedAt: afterOurs(entry, row, skewMs) });
    return true;
  }
  const task = await tx.get(job.taskId);
  if (!task) return false;
  await tx.put({ ...task, notionPageId: pageId, createdAt: row.createdMs });
  await agree(tx, job, row);
  const lacksSource = job.full && toFullFields(task, null, wallClock).source !== row.fields.source;
  if (entry.rev === job.rev && !lacksSource) {
    await tx.outbox.remove(job.taskId);
    return false;
  }
  const changedAt = afterOurs(entry, row, skewMs);
  await tx.outbox.update({ ...unsent(entry), op: 'update', pageId, changedAt });
  return true;
}

/**
 * Still a restore after its own send: only if a column that an update cannot change was restored
 * anew meanwhile. Otherwise the rest is an ordinary edit (D-71).
 */
function stillFull(entry: OutboxEntry, task: StoredTask, job: Job): boolean {
  if (!entry.full || !job.full) return entry.full;
  const now = toFullFields(task, null, wallClock);
  return (Object.keys(COLUMNS) as Column[]).some(
    (column) => COLUMNS[column].sent !== 'always' && now[column] !== job.columns[column],
  );
}

export async function updated(
  tx: TaskTx,
  job: Job,
  row: RemoteTask,
  skewMs: number,
): Promise<boolean> {
  const entry = await tx.outbox.get(job.taskId);
  if (!entry) return false;
  const task = await tx.get(job.taskId);
  if (entry.op === 'trash' || !task) {
    await tx.outbox.update({ ...unsent(entry), changedAt: afterOurs(entry, row, skewMs) });
    return true;
  }
  await agree(tx, job, row, (await tx.sync.record(job.taskId))?.base ?? null);
  if (entry.rev === job.rev) await tx.outbox.remove(job.taskId);
  else {
    const changedAt = afterOurs(entry, row, skewMs);
    await tx.outbox.update({ ...unsent(entry), full: stillFull(entry, task, job), changedAt });
  }
  return false;
}

export async function trashed(tx: TaskTx, job: Job): Promise<boolean> {
  const entry = await tx.outbox.get(job.taskId);
  if (!entry) return false;
  if (entry.rev === job.rev) {
    await tx.outbox.remove(job.taskId);
    return false;
  }
  // Put back by a restore while it was sent.
  await tx.outbox.update(unsent(entry));
  return true;
}

const isRefusal = (error: unknown): boolean =>
  error instanceof NotionRequestError && error.status !== 404;

/** The request certainly changed nothing in Notion. */
const notSaved = (job: Job, error: unknown): boolean =>
  isRefusal(error) ||
  [NotionBusyError, NoAccessError, KeyVaultError].some((kind) => error instanceof kind) ||
  // A create can be saved and its answer lack a column it did not send.
  (job.op !== 'create' && error instanceof MissingColumnError);

function stateAfter(job: Job, error: unknown, edited: boolean): OutboxState {
  if (isRefusal(error)) return edited ? 'ready' : 'failed';
  return job.op === 'create' && !notSaved(job, error) ? 'uncertain' : 'ready';
}

export async function sendFailed(tx: TaskTx, job: Job, error: unknown, now: number): Promise<void> {
  const entry = await tx.outbox.get(job.taskId);
  if (!entry) return;
  // Deleted while a create was on its way that made nothing: nothing is left to do.
  if (job.op === 'create' && entry.op === 'trash' && notSaved(job, error)) {
    await tx.outbox.remove(job.taskId);
    return;
  }
  const edited = entry.rev !== job.rev;
  // Notion may have saved a try and stamped the page later than the edit made meanwhile.
  const ours = job.op === 'update' && edited && !isRefusal(error);
  const state = stateAfter(job, error, edited);
  await tx.outbox.update({
    ...entry,
    state,
    sentTitle: state === 'uncertain' ? entry.sentTitle : null,
    changedAt: ours ? now : entry.changedAt,
    attempts: entry.attempts + 1,
    error: errorCode(error),
  });
}

/**
 * The answer of `findCreated`. A page that Notion has not touched since it was made holds what was
 * sent, so it is the agreed row; otherwise the minutes decide, as with nothing agreed.
 */
export async function linkFound(
  tx: TaskTx,
  taskId: string,
  rows: RemoteTask[],
  { skewMs, now }: { skewMs: number; now: number },
): Promise<boolean> {
  const entry = await tx.outbox.get(taskId);
  if (!entry || entry.pageId !== null) return false;
  const taken = new Set((await tx.all()).map((task) => task.notionPageId));
  for (const other of await tx.outbox.all()) taken.add(other.pageId);
  const row = rows.find((one) => !taken.has(one.pageId));
  if (!row) return notFound(tx, entry, now);
  if (entry.op === 'trash') {
    const changedAt = afterOurs(entry, row, skewMs);
    await tx.outbox.update({ ...unsent(entry), pageId: row.pageId, changedAt });
    return true;
  }
  const task = await tx.get(taskId);
  if (!task) return false;
  await tx.put({ ...task, notionPageId: row.pageId, createdAt: row.createdMs });
  const { day, time } = readFields(row.fields, null, wallClock);
  const untouched = row.editedMs <= row.createdMs;
  await tx.sync.setRecord(
    taskId,
    untouched
      ? {
          base: { fields: row.fields, day, time },
          remoteEditedAt: row.editedMs,
          missingSince: null,
        }
      : NOTHING_AGREED,
  );
  const changedAt = afterOurs(entry, row, skewMs);
  await tx.outbox.update({ ...unsent(entry), op: 'update', pageId: row.pageId, changedAt });
  return true;
}

/**
 * It did not arrive: a create is sent again, and a deleted task has nothing to trash. Not yet
 * within a minute of the create: it is looked for again later.
 */
async function notFound(tx: TaskTx, entry: OutboxEntry, now: number): Promise<boolean> {
  if (Math.abs(now - (entry.sentAt ?? 0)) < SEARCH_LAG_MS) return false;
  if (entry.op === 'trash') {
    await tx.outbox.remove(entry.taskId);
    return false;
  }
  await tx.outbox.update({ ...entry, state: 'ready', sentTitle: null });
  return true;
}
