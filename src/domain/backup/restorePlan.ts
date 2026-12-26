/** What restoring a backup file would change (LLD §10.4, §10.5). Decides only; nothing is saved. */
import type { Task } from '../task';
import { taskMembers, type BackupFile, type BackupTask } from './format';

export interface RestorePlan {
  update: BackupTask[];
  create: BackupTask[];
  remove: Task[];
  /** The store when the plan was made. The yes is tied to `remove`, not to this. */
  storeSeq: number;
}

const MINUTE_MS = 60_000;
const minuteOf = (ms: number): number => Math.floor(ms / MINUTE_MS);

/** Done before the file's range: the file cannot speak for it, so it is never touched. */
const outsideRange = (t: Task, file: BackupFile): boolean =>
  t.done && t.doneOn !== null && t.doneOn < file.doneSince;

/** Notion's creation time is cut to the minute, so the backup's minute counts as after. */
const addedSince = (t: Task, file: BackupFile): boolean =>
  minuteOf(t.createdAt) >= minuteOf(file.createdAt);

/** By id first; then by Notion page, for ids that differ, as after a new phone. */
function match(wanted: BackupTask[], held: Task[]): Map<BackupTask, Task> {
  const found = new Map<BackupTask, Task>();
  const free = new Set(held);
  const pair = (keyOf: (t: Task) => string | null) => {
    const byKey = new Map([...free].map((h) => [keyOf(h), h]));
    byKey.delete(null);
    for (const w of wanted) {
      const hit = found.has(w) ? undefined : byKey.get(keyOf(w));
      if (!hit || !free.delete(hit)) continue;
      found.set(w, hit);
    }
  };
  pair((t) => t.id);
  pair((t) => t.notionPageId);
  return found;
}

const differs = (a: Task, b: Task): boolean =>
  JSON.stringify(taskMembers(a)) !== JSON.stringify(taskMembers(b));

/** The file's values under the phone's id. The creation time cannot be restored. */
const over = (wanted: BackupTask, held: Task, pageId: string | null): BackupTask => ({
  ...wanted,
  id: held.id,
  createdAt: held.createdAt,
  notionPageId: held.notionPageId ?? pageId,
});

/**
 * `older` are the done tasks that have left the phone, read from Notion. They are matched and
 * updated, and never removed. `storeSeq` is left at 0 for the caller.
 */
export function planRestore(file: BackupFile, current: Task[], older: Task[]): RestorePlan {
  const onPhone = match(file.tasks, current);
  const inNotion = match(
    file.tasks.filter((w) => !onPhone.has(w)),
    older,
  );
  const taken = new Set(current.map((t) => t.notionPageId));
  const freePage = (pageId: string | null) => (taken.has(pageId) ? null : pageId);
  const plan: RestorePlan = { update: [], create: [], remove: [], storeSeq: 0 };
  for (const wanted of file.tasks) {
    const held = onPhone.get(wanted);
    const left = inNotion.get(wanted);
    if (held) {
      const next = over(wanted, held, freePage(wanted.notionPageId));
      if (!outsideRange(held, file) && differs(next, held)) plan.update.push(next);
    } else if (left) {
      const next = { ...wanted, notionPageId: left.notionPageId };
      // Notion knows nothing of the phone's id, creation time or snooze.
      const known = { ...left, ...pick(next) };
      if (differs(next, known)) plan.update.push(next);
    } else {
      plan.create.push({ ...wanted, notionPageId: freePage(wanted.notionPageId) });
    }
  }
  const kept = new Set(onPhone.values());
  plan.remove = current.filter(
    (t) => !kept.has(t) && !outsideRange(t, file) && addedSince(t, file),
  );
  return plan;
}

const pick = (t: BackupTask) => ({
  id: t.id,
  createdAt: t.createdAt,
  snoozedUntil: t.snoozedUntil,
});

/** True while the list the owner saw is still the list: the same tasks under the same titles. */
export function sameRemovals(shown: RestorePlan, now: RestorePlan): boolean {
  const list = (plan: RestorePlan) =>
    JSON.stringify(plan.remove.map((t) => [t.id, t.title]).sort());
  return list(shown) === list(now);
}

/**
 * Whether the screen asks before restoring. Open with the owner: whether it should also ask when
 * nothing would be removed. This is the one place to change.
 */
export const needsAsking = (plan: RestorePlan): boolean => plan.remove.length > 0;

export const withoutPastSnooze =
  (nowMs: number) =>
  <T extends Task>(t: T): T =>
    t.snoozedUntil !== null && t.snoozedUntil <= nowMs ? { ...t, snoozedUntil: null } : t;

/** Snoozes that are over are not restored. */
export const withoutPastSnoozes = (file: BackupFile, nowMs: number): BackupFile => ({
  ...file,
  tasks: file.tasks.map(withoutPastSnooze(nowMs)),
});
