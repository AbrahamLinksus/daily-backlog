/**
 * The speed test's store: a made-up task is never queued for Notion, not even after it is ticked,
 * edited, moved or deleted. It also never keeps a backup folder, so no made-up task reaches the
 * owner's backups. Everything else is the real store's.
 */
import type { Settings } from '../../domain/settings';
import type { Task } from '../../domain/task';
import type {
  OutboxOp,
  OutboxTx,
  StoredTask,
  SyncTx,
  TaskStore,
  TaskTx,
  TaskView,
} from '../../ports/store';
import { isMadeUp } from './madeUpTasks';

class LocalOnlyTx implements TaskTx {
  constructor(private readonly tx: TaskTx) {}

  get outbox(): OutboxTx {
    return this.tx.outbox;
  }

  get sync(): SyncTx {
    return this.tx.sync;
  }

  get(id: string): Promise<StoredTask | null> {
    return this.tx.get(id);
  }

  all(): Promise<StoredTask[]> {
    return this.tx.all();
  }

  put(t: StoredTask): Promise<void> {
    return this.tx.put(t);
  }

  remove(id: string): Promise<void> {
    return this.tx.remove(id);
  }

  async enqueue(taskId: string, op: OutboxOp, at: number, full?: boolean): Promise<void> {
    if (!isMadeUp(taskId)) await this.tx.enqueue(taskId, op, at, full);
  }

  markActionApplied(actionId: string): Promise<boolean> {
    return this.tx.markActionApplied(actionId);
  }

  getSetting<K extends keyof Settings>(k: K): Promise<Settings[K]> {
    return this.tx.getSetting(k);
  }

  async setSetting<K extends keyof Settings>(k: K, v: Settings[K]): Promise<void> {
    if (k !== 'backupFolderUri') await this.tx.setSetting(k, v);
  }
}

export class LocalOnlyStore implements TaskStore {
  constructor(private readonly store: TaskStore) {}

  all(): Promise<Task[]> {
    return this.store.all();
  }

  storeSeq(): Promise<number> {
    return this.store.storeSeq();
  }

  setting<K extends keyof Settings>(k: K): Promise<Settings[K]> {
    return this.store.setting(k);
  }

  subscribe(listener: () => void): () => void {
    return this.store.subscribe(listener);
  }

  view<T>(work: (view: TaskView) => Promise<T>): Promise<T> {
    return this.store.view(work);
  }

  mutate<T>(work: (tx: TaskTx) => Promise<T>): Promise<T> {
    return this.store.mutate((tx) => work(new LocalOnlyTx(tx)));
  }
}
