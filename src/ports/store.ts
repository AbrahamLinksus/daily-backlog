/** The local store (LLD §3.1) and its send queue (LLD §3.3, §3.5). */
import type { Settings } from '../domain/settings';
import type { Agreed } from '../domain/sync/mapping';
import type { Task } from '../domain/task';

export interface StoredTask extends Task {
  /** Time of the last local edit. */
  changedAt: number;
}

export type OutboxOp = 'create' | 'update' | 'trash';
export type OutboxState = 'ready' | 'sending' | 'uncertain' | 'failed';

/** The one unsent change of a task (LLD §3.3). */
export interface OutboxEntry {
  /** The order in which changes began; a later edit keeps it. */
  seq: number;
  taskId: string;
  /** Kept here because a trashed task has no row any more. */
  pageId: string | null;
  op: OutboxOp;
  /** Goes up with every edit, so a sender can tell that one arrived while it was sending. */
  rev: number;
  /** Send every column. */
  full: boolean;
  changedAt: number;
  state: OutboxState;
  sentAt: number | null;
  attempts: number;
  /** When it last got no answer, only to send it after the others. Not a time to wait for. */
  nextTryAt: number | null;
  error: string | null;
  /** The title of a create that may have arrived (D-89). Never logged, never in a backup. */
  sentTitle: string | null;
}

export interface OutboxTx {
  /** In `seq` order. */
  all(): Promise<OutboxEntry[]>;
  get(taskId: string): Promise<OutboxEntry | null>;
  /**
   * Writes the whole row over the task's row, keeping its `seq`. Adds nothing: that is `enqueue`.
   * Read the entry in this same transaction, and never keep it over a network call: it would undo
   * an edit made meanwhile.
   */
  update(entry: OutboxEntry): Promise<void>;
  remove(taskId: string): Promise<void>;
}

/** What the sync keeps of a task beside the task itself (LLD §3.3). */
export interface SyncRecord {
  /** The row as last agreed with Notion; null until there is one. */
  base: Agreed | null;
  remoteEditedAt: number | null;
  /** The first 404 of the page. */
  missingSince: number | null;
}

/**
 * The sync's own numbers in `meta`.
 * `asked_empty`: the question about an empty Notion is open, about that many tasks. `kept_empty`: it was answered with
 * Keep (D-88). At most one of the two is set.
 */
export type SyncMark = 'lease' | 'asked_empty' | 'kept_empty';

export interface SyncTx {
  /**
   * All null for a task that has no row. null when what is stored cannot be read: such a task is
   * neither removed nor written over by the sync.
   */
  record(taskId: string): Promise<SyncRecord | null>;
  /** Does nothing for a task that has no row. `put` and `enqueue` leave the record as it is. */
  setRecord(taskId: string, record: SyncRecord): Promise<void>;
  mark(name: SyncMark): Promise<number | null>;
  /** null removes it. */
  setMark(name: SyncMark, value: number | null): Promise<void>;
}

export interface TaskTx {
  get(id: string): Promise<StoredTask | null>;
  all(): Promise<StoredTask[]>;
  put(t: StoredTask): Promise<void>;
  /** Leaves the task's unsent change: a trashed task still has to be sent. */
  remove(id: string): Promise<void>;
  /**
   * Records one local edit for sending. Call it after `put`, and before `remove` for a trash:
   * the task's row must exist. Whether it is sent as a create or an update follows from whether the
   * task has a Notion page. Trashing a task that Notion has never had leaves nothing to send.
   */
  enqueue(taskId: string, op: OutboxOp, at: number, full?: boolean): Promise<void>;
  outbox: OutboxTx;
  sync: SyncTx;
  /** False means the action was already applied. */
  markActionApplied(actionId: string): Promise<boolean>;
  getSetting<K extends keyof Settings>(k: K): Promise<Settings[K]>;
  setSetting<K extends keyof Settings>(k: K, v: Settings[K]): Promise<void>;
}

/** What can be read together, without a change that subscribers would be told of. */
export interface TaskView {
  all(): Promise<StoredTask[]>;
  getSetting<K extends keyof Settings>(k: K): Promise<Settings[K]>;
  outbox: Pick<OutboxTx, 'all'>;
  sync: Pick<SyncTx, 'record' | 'mark'>;
}

export interface TaskStore {
  /** One transaction that only reads: no subscriber is told and the store's number stays. */
  view<T>(work: (view: TaskView) => Promise<T>): Promise<T>;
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
