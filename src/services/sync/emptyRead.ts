/** Notion returned none of the tasks the phone knows (LLD §5.3 C, D-87, D-88). */
import { rangeStart } from '../../domain/backup/format';
import type { Day } from '../../domain/dates';
import type { RemoteTask } from '../../domain/sync/mapping';
import type { OutboxEntry, StoredTask, TaskTx, TaskView } from '../../ports/store';
import { leftRange } from './missing';
import { isRestore } from './rows';

/** The tasks a question counted: id to what the task and its unsent change were then. */
export type Counted = ReadonlyMap<string, string>;

/**
 * The tasks the question counts and Remove takes: linked ones, without restores still to be sent
 * (D-87), without done tasks that have left the range anyway and without any whose sync record
 * cannot be read.
 */
export async function emptyReadTasks(tx: TaskView, since: Day): Promise<StoredTask[]> {
  const entries = new Map((await tx.outbox.all()).map((entry) => [entry.taskId, entry]));
  const picked: StoredTask[] = [];
  for (const task of await tx.all()) {
    const entry = entries.get(task.id) ?? null;
    if (task.notionPageId === null || isRestore(entry) || leftRange(task, entry, since)) continue;
    if ((await tx.sync.record(task.id)) !== null) picked.push(task);
  }
  return picked;
}

/**
 * How many tasks the open question is about, whatever the state says meanwhile (D-88): those of
 * `counted` that are still there. After a restart there is no `counted`, and the stored number
 * serves. Null while no question is open.
 */
export async function askedCount(
  view: TaskView,
  today: Day,
  counted: Counted | null,
): Promise<number | null> {
  const stored = await view.sync.mark('asked_empty');
  if (stored === null || (await view.getSetting('sync')).kind === 'not_connected') return null;
  const tasks = await emptyReadTasks(view, rangeStart(today));
  if (counted) return tasks.filter((task) => counted.has(task.id)).length;
  return Math.min(stored, tasks.length);
}

/** The known tasks whose page is not among the rows. */
export function missingFrom(known: StoredTask[], rows: RemoteTask[]): StoredTask[] {
  const seen = new Set(rows.map((row) => row.pageId));
  return known.filter((task) => !seen.has(task.notionPageId ?? ''));
}

/**
 * No row at all, or none of two or more known pages, whatever new pages there are. One known task
 * missing among other rows is an ordinary deletion (SPEC F-8).
 */
export function looksEmpty(known: StoredTask[], rows: RemoteTask[]): boolean {
  const none = known.length > 0 && missingFrom(known, rows).length === known.length;
  return none && (rows.length === 0 || known.length > 1);
}

const asItIs = async (tx: TaskTx, task: StoredTask): Promise<string> =>
  JSON.stringify([task, (await tx.outbox.get(task.id))?.rev ?? null]);

export async function countTasks(tx: TaskTx, tasks: StoredTask[]): Promise<Counted> {
  const counted = new Map<string, string>();
  for (const task of tasks) {
    counted.set(task.id, await asItIs(tx, task));
  }
  return counted;
}

/** The first count, without what is back since; if nothing of it is left, the count of now. */
export function stillMissing(first: Counted, now: Counted): Counted {
  const left = new Map([...first].filter(([id]) => now.has(id)));
  return left.size > 0 ? left : now;
}

/** Only what the question counted and nothing has touched since: not edited, ticked or sent. */
export async function removeCounted(tx: TaskTx, counted: Counted, since: Day): Promise<void> {
  for (const task of await emptyReadTasks(tx, since)) {
    if (counted.get(task.id) !== (await asItIs(tx, task))) continue;
    await tx.remove(task.id);
    await tx.outbox.remove(task.id);
  }
}

/** `ask`: the question is open. `kept`: Keep holds. `go`: the missing tasks may be looked at. */
export type Judged =
  { kind: 'ask'; counted: Counted; merge: boolean } | { kind: 'kept' | 'go'; merge: true };

async function setMarks(tx: TaskTx, asked: number | null): Promise<void> {
  await tx.sync.setMark('asked_empty', asked);
  await tx.sync.setMark('kept_empty', null);
}

/**
 * What a complete read means for the question. Once asked it stays until it is answered, and Keep
 * holds until Sync now (D-88); a failed sync or a restart changes neither. While either holds, any
 * task still missing brings the question (again): after Keep, Sync now removes nothing by itself.
 */
export async function judgeRead(
  tx: TaskTx,
  rows: RemoteTask[],
  { since, manual }: { since: Day; manual: boolean },
): Promise<Judged> {
  const asked = await tx.sync.mark('asked_empty');
  const kept = await tx.sync.mark('kept_empty');
  if (kept !== null && !manual) return { kind: 'kept', merge: true };
  const known = await emptyReadTasks(tx, since);
  const gone = missingFrom(known, rows);
  const empty = looksEmpty(known, rows);
  const held = asked !== null || kept !== null;
  if (gone.length === 0 || (!held && !empty)) {
    await setMarks(tx, null);
    return { kind: 'go', merge: true };
  }
  // The number stays as stored until the state of this read is saved with its own.
  await setMarks(tx, asked ?? gone.length);
  // Rows without any known page are not taken in: the question is about what is here now.
  return { kind: 'ask', counted: await countTasks(tx, gone), merge: !empty };
}

/**
 * What the sender may send. While the question is open the phone's changes wait, except restored
 * tasks, which the question leaves out and which are sent (D-87).
 */
export const toSend = (entries: OutboxEntry[], asked: boolean): OutboxEntry[] =>
  asked ? entries.filter((entry) => isRestore(entry) && entry.op !== 'trash') : entries;
