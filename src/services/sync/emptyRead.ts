/** Notion returned no rows at all (LLD §5.3 C, D-87). */
import type { Day } from '../../domain/dates';
import type { SyncState } from '../../domain/settings';
import type { OutboxEntry, StoredTask, TaskTx } from '../../ports/store';
import { leftRange } from './missing';
import { isRestore } from './rows';

/** The tasks a question counted: id to what the task and its unsent change were then. */
export type Counted = ReadonlyMap<string, string>;

/**
 * The tasks the question counts and Remove takes: linked ones, without restores still to be sent
 * (D-87), without done tasks that have left the range anyway and without any whose sync record
 * cannot be read.
 */
export async function emptyReadTasks(tx: TaskTx, since: Day): Promise<StoredTask[]> {
  const entries = new Map((await tx.outbox.all()).map((entry) => [entry.taskId, entry]));
  const picked: StoredTask[] = [];
  for (const task of await tx.all()) {
    const entry = entries.get(task.id) ?? null;
    if (task.notionPageId === null || isRestore(entry) || leftRange(task, entry, since)) continue;
    if ((await tx.sync.record(task.id)) !== null) picked.push(task);
  }
  return picked;
}

const asItIs = async (tx: TaskTx, task: StoredTask): Promise<string> =>
  JSON.stringify([task, (await tx.outbox.get(task.id))?.rev ?? null]);

export async function countTasks(tx: TaskTx, since: Day): Promise<Counted> {
  const counted = new Map<string, string>();
  for (const task of await emptyReadTasks(tx, since)) {
    counted.set(task.id, await asItIs(tx, task));
  }
  return counted;
}

/** Only what the question counted and nothing has touched since: not edited, ticked or sent. */
export async function removeCounted(tx: TaskTx, counted: Counted, since: Day): Promise<void> {
  for (const task of await emptyReadTasks(tx, since)) {
    if (counted.get(task.id) !== (await asItIs(tx, task))) continue;
    await tx.remove(task.id);
    await tx.outbox.remove(task.id);
  }
}

/**
 * What the sender may send. While the question is open the phone's changes wait, except restored
 * tasks, which the question leaves out and which are sent (D-87).
 */
export const toSend = (entries: OutboxEntry[], state: SyncState): OutboxEntry[] =>
  state.kind === 'ask_empty'
    ? entries.filter((entry) => isRestore(entry) && entry.op !== 'trash')
    : entries;
