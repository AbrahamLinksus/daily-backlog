/** The local store (LLD §3.1). The send queue joins `TaskTx` with sync (LLD §5). */
import type { Settings } from '../domain/settings';
import type { Task } from '../domain/task';

export interface StoredTask extends Task {
  /** Time of the last local edit. */
  changedAt: number;
}

export interface TaskTx {
  get(id: string): Promise<StoredTask | null>;
  all(): Promise<StoredTask[]>;
  put(t: StoredTask): Promise<void>;
  remove(id: string): Promise<void>;
  /** False means the action was already applied. */
  markActionApplied(actionId: string): Promise<boolean>;
  getSetting<K extends keyof Settings>(k: K): Promise<Settings[K]>;
  setSetting<K extends keyof Settings>(k: K, v: Settings[K]): Promise<void>;
}

export interface TaskStore {
  all(): Promise<Task[]>;
  storeSeq(): Promise<number>;
  /** Reading a setting is not a change: `store_seq` stays and nobody is notified. */
  setting<K extends keyof Settings>(k: K): Promise<Settings[K]>;
  /** Returns the function that unsubscribes. Listeners handle their own errors. */
  subscribe(listener: () => void): () => void;
  /** Adds 1 to `store_seq`, then notifies. `work` must not call `mutate` again. */
  mutate<T>(work: (tx: TaskTx) => Promise<T>): Promise<T>;
}

export interface KeyVault {
  get(): Promise<string | null>;
  set(key: string): Promise<void>;
  clear(): Promise<void>;
}
