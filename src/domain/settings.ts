/** Settings kept in the local store (LLD §3.1) and the sync state among them (LLD §5.1). */
import type { Clock24, Day } from './dates';

export type SyncState =
  | { kind: 'not_connected' }
  | { kind: 'ok'; at: number }
  | { kind: 'offline'; since: number }
  | { kind: 'no_access' }
  | { kind: 'missing_column'; name: string }
  | { kind: 'busy'; until: number }
  | { kind: 'ask_empty'; count: number }
  /** Online, but the latest tasks could not be read, or not all of them. */
  | { kind: 'read_failed' };

export interface Settings {
  morning: Clock24;
  evening: Clock24;
  remindersOn: boolean;
  hideNamesOnWidget: boolean;
  characterSoundsOn: boolean;
  selectedPackId: string;
  gaveUpOn: Day | null;
  dataSourceId: string | null;
  databaseName: string | null;
  backupFolderUri: string | null;
  lastBackup: { day: Day; ok: boolean } | null;
  sync: SyncState;
}

/** Disconnecting keeps the database's id, so the sync state says whether the app is connected. */
export const isConnected = (s: Pick<Settings, 'dataSourceId' | 'sync'>): boolean =>
  s.dataSourceId !== null && s.sync.kind !== 'not_connected';
