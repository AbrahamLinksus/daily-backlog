/** What restoring a backup needs beyond the backup folder (LLD §10.4, §10.5). */
import type { Day } from '../domain/dates';
import type { Task } from '../domain/task';
import type { FolderFile } from './files';

/** The file the owner picked to restore. */
export interface PickedFiles {
  /** The address of the one file the owner picks; null if they close the picker. */
  pick(): Promise<string | null>;
  read(uri: string): Promise<string>;
}

/** The safety copies in the app's private folder. */
export interface SafetyCopies {
  files(): Promise<FolderFile[]>;
  /** A new, empty file of that name. Fails if the name is taken. */
  create(name: string): Promise<FolderFile>;
}

export interface RestoreSync {
  /**
   * The full sync before a plan. With Notion connected it throws `NotionOfflineError` without
   * internet, and gives the done tasks from `doneSince` on that have left the phone. Without
   * Notion it does nothing and gives none.
   */
  beforeRestore(doneSince: Day): Promise<Task[]>;
}
