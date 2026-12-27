/** The database in use, when another one is chosen (LLD §5.5, D-92). */
import type { Day } from '../../domain/dates';
import {
  MissingColumnError,
  NoAccessError,
  NotionDataError,
  OldColumnError,
  OldDatabaseRefusedError,
} from '../../domain/errors';
import type { NotionApi } from '../../ports/notion';
import type { KeyVault, TaskTx } from '../../ports/store';
import { leftRange } from './missing';
import { NOTHING_AGREED } from './rows';

export interface Readers {
  /** With the key that is not saved yet. */
  chosen: NotionApi;
  /** With the stored key. */
  stored: NotionApi;
  vault: Pick<KeyVault, 'get'>;
}

const notFound = (error: NoAccessError): boolean =>
  error.status === 404 && error.code === 'object_not_found';

async function pagesIn(notion: NotionApi, old: string, since: Day): Promise<Set<string>> {
  try {
    const { rows, complete } = await notion.queryRange(old, since);
    // Half a read would take the rest for tasks that are on the phone only.
    if (!complete) throw new NotionDataError('/v1/data_sources');
    return new Set(rows.map((row) => row.pageId));
  } catch (error) {
    if (error instanceof MissingColumnError) throw new OldColumnError(error.column);
    throw error;
  }
}

/**
 * The pages the old database has; null when it is gone. The new key may never have had access to
 * it, so only the stored key can tell. Without one, as after a disconnect, "gone" and "not allowed"
 * look the same, and the owner is asked.
 */
export async function pagesOfOld(
  { chosen, stored, vault }: Readers,
  old: string,
  since: Day,
): Promise<ReadonlySet<string> | null> {
  try {
    return await pagesIn(chosen, old, since);
  } catch (error) {
    if (!(error instanceof NoAccessError)) throw error;
    if ((await vault.get()) === null) {
      if (notFound(error)) return null;
      throw error;
    }
  }
  try {
    return await pagesIn(stored, old, since);
  } catch (error) {
    if (!(error instanceof NoAccessError)) throw error;
    if (notFound(error)) return null;
    throw new OldDatabaseRefusedError(error.path, error.status, error.code);
  }
}

/**
 * The phone's copy of the old database goes: the tasks whose pages it just gave, and done tasks
 * past the range. Every other task is on the phone only, so it stays and is made anew in the new
 * database, with every column. `held` null: the old database is gone, so every task stays.
 */
export async function leaveOld(
  tx: TaskTx,
  held: ReadonlySet<string> | null,
  since: Day,
): Promise<void> {
  // First, or a queued row would give a task its old page id back. Rows wait here only when the
  // database is gone.
  for (const { taskId } of await tx.outbox.all()) await tx.outbox.remove(taskId);
  for (const task of await tx.all()) {
    const { id, notionPageId, changedAt } = task;
    const there = held !== null && notionPageId !== null;
    if (there && (held.has(notionPageId) || leftRange(task, null, since))) {
      await tx.remove(id);
      continue;
    }
    await tx.put({ ...task, notionPageId: null });
    await tx.sync.setRecord(id, NOTHING_AGREED);
    await tx.enqueue(id, 'create', changedAt, true);
  }
}
