/** The order of events around one send: kills, hangs and changes made while Notion is asked. */
import { SyncService } from '../../../src/services/sync/syncService';
import type { NotionApi } from '../../../src/ports/notion';
import type { StoredTask } from '../../../src/ports/store';
import { task } from '../../adapters/sqlite/fixtures';
import { TASK_ID } from '../../fakes/fakeNative';
import { MINUTE, type Synced } from './syncSetup';

type Write = 'createPage' | 'updatePage';

/** A task added on the phone that Notion has not seen. */
export async function addTask(s: Synced, patch: Partial<StoredTask> = {}, id = TASK_ID) {
  await s.store.mutate(async (tx) => {
    await tx.put(task({ id, ...patch }));
    await tx.enqueue(id, 'create', s.clock.value.ms);
  });
  return id;
}

export const live = (s: Synced) => [...s.notion.rows.values()].filter((row) => !row.inTrash);
export const liveTitles = (s: Synced) => live(s).map((row) => row.task.fields.title);

/** Runs `during` once, while the request is on its way; `saved`: after Notion has saved it. */
export function during(s: Synced, call: Write, saved: boolean, work: () => Promise<void>) {
  const notion: NotionApi = s.notion;
  const real = notion[call].bind(s.notion) as (...args: unknown[]) => Promise<never>;
  notion[call] = async (...args: unknown[]) => {
    notion[call] = real;
    if (!saved) await work();
    const answer = await real(...args);
    if (saved) await work();
    return answer;
  };
}

/**
 * Starts a sync and kills the app during the request: the first instance never hears an answer.
 * Returns the instance of the next start, after the lease has run out.
 */
export async function killedDuring(s: Synced, call: Write, saved: boolean): Promise<SyncService> {
  let reached = (): void => {};
  const atRequest = new Promise<void>((resolve) => (reached = resolve));
  const notion: NotionApi = s.notion;
  const real = notion[call].bind(s.notion) as (...args: unknown[]) => Promise<never>;
  notion[call] = async (...args: unknown[]) => {
    notion[call] = real;
    if (saved) await real(...args);
    reached();
    return new Promise<never>(() => {});
  };
  void s.sync.syncNow('open');
  await atRequest;
  s.later(5 * MINUTE);
  return new SyncService(s.deps);
}
