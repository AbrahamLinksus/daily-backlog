import type { StoredTask, TaskStore } from '../../ports/store';

/**
 * Puts the tasks into a store nobody has used, in one transaction, and returns how many. Nothing is
 * queued for Notion.
 *
 * A store that was ever changed is left alone, even if its tasks are gone again. The rows are looked
 * at inside the transaction as well, so that of two starts close together only one fills: any task,
 * open or done, and any unsent change, such as a deletion still to be sent.
 */
export async function fillEmptyStore(store: TaskStore, make: () => StoredTask[]): Promise<number> {
  if ((await store.storeSeq()) !== 0) return 0;
  return store.mutate(async (tx) => {
    const tasks = await tx.all();
    const unsent = await tx.outbox.all();
    if (tasks.length > 0 || unsent.length > 0) return 0;
    const made = make();
    for (const task of made) await tx.put(task);
    return made.length;
  });
}
