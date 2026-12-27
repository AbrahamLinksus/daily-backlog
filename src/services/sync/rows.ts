/** Brings the rows read from Notion into the store (LLD §5.3 A), inside one transaction. */
import { wallClock } from '../../domain/dates';
import {
  readFields,
  toFields,
  toFullFields,
  type Agreed,
  type NotionValues,
  type RemoteTask,
} from '../../domain/sync/mapping';
import { reconcile } from '../../domain/sync/reconcile';
import type { Logger } from '../../ports/logger';
import type { IdPort } from '../../ports/native';
import type { OutboxEntry, StoredTask, SyncRecord, TaskTx } from '../../ports/store';
import { LEASE_MS } from './lease';

export interface RowContext {
  /** Notion's clock minus the phone's. */
  skewMs: number;
  ids: IdPort;
  logger: Pick<Logger, 'log'>;
}

/** What the phone holds for one page. A trash not yet sent has an entry and no task. */
export interface Held {
  task: StoredTask | null;
  entry: OutboxEntry | null;
}

const MINUTE_MS = 60_000;

export const NOTHING_AGREED: SyncRecord = { base: null, remoteEditedAt: null, missingSince: null };

export const logUnreadable = (logger: RowContext['logger'], id: string): void =>
  logger.log('sync.record_unreadable', { id, code: 'StoreDataError' });

/** A restore still to be sent. A trashed task has no row, so none of these is a trash. */
export const isRestore = (entry: OutboxEntry | null): boolean => entry?.full === true;

const neverSent = ({ source, plainLabels, labels }: NotionValues) => ({
  source,
  plainLabels,
  labels,
});

async function agree(tx: TaskTx, id: string, row: RemoteTask, when: Pick<Agreed, 'day' | 'time'>) {
  const base = { fields: row.fields, day: when.day, time: when.time };
  await tx.sync.setRecord(id, { base, remoteEditedAt: row.editedMs, missingSince: null });
}

/** A snooze belongs to the day and time it was made for. */
function taken(task: StoredTask | null, id: string, row: RemoteTask, values: NotionValues) {
  const moved = task !== null && (task.day !== values.day || task.time !== values.time);
  const next: StoredTask = {
    ...{ id, snoozedUntil: null, changedAt: row.createdMs, ...task, ...values },
    notionPageId: row.pageId,
    createdAt: row.createdMs,
  };
  return moved ? { ...next, snoozedUntil: null } : next;
}

async function takeRemote(tx: TaskTx, row: RemoteTask, held: Held, record: SyncRecord, id: string) {
  const values = readFields(row.fields, record.base, wallClock);
  await tx.put(taken(held.task, id, row, values));
  await agree(tx, id, row, values);
  await tx.outbox.remove(id);
}

/** Both say the same: the phone's day and time stay, the rest it never sends follows Notion. */
async function settle(tx: TaskTx, row: RemoteTask, task: StoredTask, record: SyncRecord) {
  const values = readFields(row.fields, record.base, wallClock);
  await tx.put({ ...task, ...neverSent(values) });
  await agree(tx, task.id, row, task);
  await tx.outbox.remove(task.id);
}

/**
 * The phone's change waits for sending. The base becomes Notion's row with the day and time the
 * phone would show for it, so that what the phone holds otherwise counts as changed.
 */
async function keepPhone(tx: TaskTx, row: RemoteTask, held: Held, record: SyncRecord) {
  const { task, entry } = held;
  if (!task) return;
  const restored = isRestore(entry);
  const values = readFields(row.fields, restored ? null : record.base, wallClock);
  // A restore sends every column from the task, so it takes none from Notion.
  if (!restored) await tx.put({ ...task, ...neverSent(values) });
  await agree(tx, task.id, row, values);
}

/**
 * The phone's time, moved to the middle of the minute Notion stamped the row with: a clock
 * difference that moves by under a second then does not change which minute is later.
 */
export const afterStamp = (changedAt: number, row: RemoteTask, skewMs: number): number =>
  Math.max(changedAt, row.editedMs - skewMs + MINUTE_MS / 2);

/**
 * A change still `sending` when the row is read was cut off with its request. If it was edited
 * after the request went out, a stamp from within that request is not a newer edit in Notion.
 */
function changedAt(entry: OutboxEntry, row: RemoteTask, skewMs: number): number {
  const { state, pageId, sentAt } = entry;
  const cut = state === 'sending' && pageId !== null && sentAt !== null;
  const ours = cut && entry.changedAt >= sentAt && row.editedMs - skewMs <= sentAt + LEASE_MS;
  return ours ? afterStamp(entry.changedAt, row, skewMs) : entry.changedAt;
}

function decide(row: RemoteTask, held: Held, record: SyncRecord, skewMs: number) {
  const { task, entry } = held;
  const full = isRestore(entry);
  // What was agreed before a restore is not relied on.
  const base = full ? null : record.base;
  const write = full ? toFullFields : toFields;
  const fields = task ? write(task, base, wallClock) : null;
  const at = entry ? changedAt(entry, row, skewMs) : null;
  const local = { fields, changedAt: at, full };
  return reconcile(base?.fields ?? null, local, row, skewMs);
}

/**
 * An unreadable record is written anew only where nothing of the phone's can be lost: nothing
 * unsent, or an unsent change that says what the row says. Otherwise the task is left as it is.
 */
const canHeal = (row: RemoteTask, held: Held, skewMs: number): boolean =>
  held.entry === null || decide(row, held, NOTHING_AGREED, skewMs) === 'settle';

async function updateRow(tx: TaskTx, row: RemoteTask, held: Held, id: string, ctx: RowContext) {
  const stored = held.task ? await tx.sync.record(id) : NOTHING_AGREED;
  if (!stored) {
    logUnreadable(ctx.logger, id);
    if (!canHeal(row, held, ctx.skewMs)) return;
  }
  const record = stored ?? NOTHING_AGREED;
  const decision = decide(row, held, record, ctx.skewMs);
  if (decision === 'take_remote') await takeRemote(tx, row, held, record, id);
  else if (decision === 'send_local') await keepPhone(tx, row, held, record);
  else if (decision === 'settle' && held.task) await settle(tx, row, held.task, record);
  else if (record.missingSince !== null) {
    await tx.sync.setRecord(id, { ...record, missingSince: null });
  }
}

export async function applyRow(
  tx: TaskTx,
  row: RemoteTask,
  held: Held,
  ctx: RowContext,
): Promise<void> {
  const id = held.task?.id ?? held.entry?.taskId;
  if (id !== undefined) return updateRow(tx, row, held, id, ctx);
  await takeRemote(tx, row, held, NOTHING_AGREED, ctx.ids.newId());
}

/** Whether a request for this change went out and may have arrived. */
export const mayHaveArrived = (entry: OutboxEntry): boolean =>
  entry.state === 'sending' || entry.state === 'uncertain';

/** Notion cuts creation times to the minute, so a search starts a minute early, at the minute. */
export function createdSince(entry: OutboxEntry, skewMs: number): number {
  const since = (entry.sentAt ?? 0) + skewMs - MINUTE_MS;
  return since - (since % MINUTE_MS);
}

/** The title the create went out with; an entry from before it was stored has the task's. */
export function sentTitle(entry: OutboxEntry, task: StoredTask | null): string | undefined {
  return entry.sentTitle ?? (task ? toFields(task, null, wallClock).title : undefined);
}

/**
 * Creates that may have reached Notion without the phone hearing of it (LLD §5.3 D), also of a
 * task that was deleted meanwhile.
 */
function unconfirmed(tasks: StoredTask[], entries: OutboxEntry[], ctx: RowContext) {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  return entries.flatMap((entry) => {
    if (entry.pageId !== null || !mayHaveArrived(entry)) return [];
    const title = sentTitle(entry, byId.get(entry.taskId) ?? null);
    return title === undefined ? [] : [{ title, since: createdSince(entry, ctx.skewMs) }];
  });
}

/** The row may be the sender's to link: adding it here would make a second task. */
const maybeOurs = (row: RemoteTask, creates: ReturnType<typeof unconfirmed>): boolean =>
  row.fields.source === 'App' &&
  creates.some((c) => c.title === row.fields.title && row.createdMs >= c.since);

/** A row without a title is still being typed; it comes once it has one. */
const blank = (row: RemoteTask): boolean => readFields(row.fields, null, wallClock).title === '';

/** Looks up what the phone holds for a row. */
function holder(tasks: StoredTask[], entries: OutboxEntry[]) {
  const byPage = new Map(tasks.map((task) => [task.notionPageId, task]));
  const byTask = new Map(entries.map((entry) => [entry.taskId, entry]));
  const trashes = new Map(entries.filter((e) => e.op === 'trash').map((e) => [e.pageId, e]));
  return (pageId: string): Held => {
    const task = byPage.get(pageId) ?? null;
    return { task, entry: (task ? byTask.get(task.id) : trashes.get(pageId)) ?? null };
  };
}

export async function applyRows(tx: TaskTx, rows: RemoteTask[], ctx: RowContext): Promise<void> {
  const tasks = await tx.all();
  const entries = await tx.outbox.all();
  const heldFor = holder(tasks, entries);
  const creates = unconfirmed(tasks, entries, ctx);
  let blanks = 0;
  for (const row of rows) {
    const held = heldFor(row.pageId);
    const unknown = !held.task && !held.entry;
    if (unknown && blank(row)) blanks += 1;
    else if (!unknown || !maybeOurs(row, creates)) await applyRow(tx, row, held, ctx);
  }
  if (blanks > 0) ctx.logger.log('sync.blank_rows', { count: blanks });
}
