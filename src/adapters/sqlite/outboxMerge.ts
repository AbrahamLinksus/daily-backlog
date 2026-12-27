/** What a task's one unsent change becomes after another local edit (LLD §3.5). */
import type { OutboxEntry, OutboxOp } from '../../ports/store';

export interface Edit {
  taskId: string;
  op: OutboxOp;
  at: number;
  full: boolean;
}

/** The task's row, as far as the queue needs it. */
export interface EditedTask {
  pageId: string | null;
  localRev: number;
}

/** A new row has no `seq` yet; the database gives it the next one. */
export type QueuedEntry = Omit<OutboxEntry, 'seq'>;

const fresh = (taskId: string) => ({
  taskId,
  state: 'ready' as const,
  sentAt: null,
  attempts: 0,
  nextTryAt: null,
  error: null,
  sentTitle: null,
});

/** A create that is being sent, or may have arrived, is not one of these. */
const neverSent = (old: OutboxEntry): boolean =>
  old.op === 'create' && (old.state === 'ready' || old.state === 'failed');

/** A failed change is tried again after an edit; any other keeps how far its sending got. */
function carried(old: OutboxEntry) {
  if (old.state === 'failed') return fresh(old.taskId);
  const { taskId, state, sentAt, attempts, nextTryAt, error, sentTitle } = old;
  return { taskId, state, sentAt, attempts, nextTryAt, error, sentTitle };
}

/**
 * A create that may have arrived stays without a page until it is looked for (LLD §5.4), also when
 * it was deleted meanwhile and a restore brings the old page id back: otherwise a second new page
 * is made.
 */
const unconfirmedCreate = (old: OutboxEntry | null): boolean =>
  old !== null && old.pageId === null && (old.state === 'sending' || old.state === 'uncertain');

/** Notion has no page to trash, and none can be on its way. */
const nothingToTrash = (old: OutboxEntry | null, pageId: string | null): boolean =>
  pageId === null && (old === null || neverSent(old));

const opFor = (edit: Edit, pageId: string | null): OutboxOp => {
  if (edit.op === 'trash') return 'trash';
  return pageId === null ? 'create' : 'update';
};

/** Null when nothing is left to send. */
export function mergeEdit(
  old: OutboxEntry | null,
  task: EditedTask,
  edit: Edit,
): QueuedEntry | null {
  const pageId = unconfirmedCreate(old) ? null : (task.pageId ?? old?.pageId ?? null);
  if (edit.op === 'trash' && nothingToTrash(old, pageId)) return null;
  const before = old ? { ...carried(old), rev: old.rev, full: old.full } : null;
  const { rev, full, ...progress } = before ?? { ...fresh(edit.taskId), rev: 0, full: false };
  return {
    ...progress,
    pageId,
    op: opFor(edit, pageId),
    // Above both, so it never repeats for a task that was trashed and then put back.
    rev: Math.max(task.localRev, rev) + 1,
    full: edit.full || full,
    changedAt: edit.at,
  };
}
