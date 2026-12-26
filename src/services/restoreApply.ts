/** Carries a restore plan out inside one transaction (LLD §10.4, §10.5). */
import { taskMembers, type BackupSettings, type BackupTask } from '../domain/backup/format';
import type { RestorePlan } from '../domain/backup/restorePlan';
import type { StoredTask, TaskTx } from '../ports/store';

/** A snooze is kept on the phone only, so a task that differs in nothing else is not sent. */
const onlySnoozeDiffers = (held: StoredTask, task: BackupTask): boolean =>
  JSON.stringify(taskMembers({ ...held, snoozedUntil: task.snoozedUntil })) ===
  JSON.stringify(taskMembers(task));

/**
 * One task of the file, saved and queued in full. A task deleted on the phone and not yet sent
 * keeps its Notion page, so it is taken out of the trash and no second page is made. Returns the
 * page, if it has one.
 */
async function restoreTask(tx: TaskTx, task: BackupTask, at: number): Promise<string | null> {
  const held = await tx.get(task.id);
  const unsent = await tx.outbox.get(task.id);
  const notionPageId = task.notionPageId ?? unsent?.pageId ?? null;
  const next = { ...task, notionPageId, changedAt: at };
  await tx.put(next);
  if (!held || !onlySnoozeDiffers(held, next)) await tx.enqueue(task.id, 'update', at, true);
  return notionPageId;
}

/**
 * A page that a restored task holds must not be trashed under another task's id. The queue is read
 * once, however many tasks there are.
 */
async function dropTrashOf(tx: TaskTx, pages: Set<string | null>): Promise<void> {
  for (const entry of await tx.outbox.all()) {
    if (entry.op !== 'trash' || entry.pageId === null || !pages.has(entry.pageId)) continue;
    await tx.outbox.remove(entry.taskId);
  }
}

async function applySettings(tx: TaskTx, s: BackupSettings): Promise<void> {
  await tx.setSetting('morning', s.morning);
  await tx.setSetting('evening', s.evening);
  await tx.setSetting('remindersOn', s.remindersOn);
  await tx.setSetting('hideNamesOnWidget', s.hideNamesOnWidget);
  await tx.setSetting('characterSoundsOn', s.characterSoundsOn);
}

/** Removals first: they free what the tasks of the file may need. */
export async function applyPlan(
  tx: TaskTx,
  plan: RestorePlan,
  settings: BackupSettings,
  at: number,
): Promise<void> {
  for (const task of plan.remove) {
    await tx.enqueue(task.id, 'trash', at);
    await tx.remove(task.id);
  }
  const pages = new Set<string | null>();
  for (const task of [...plan.update, ...plan.create]) {
    pages.add(await restoreTask(tx, task, at));
  }
  await dropTrashOf(tx, pages);
  await applySettings(tx, settings);
}
