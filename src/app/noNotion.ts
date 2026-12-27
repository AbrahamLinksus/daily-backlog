/**
 * What the app is wired with while Notion is not connected. Nothing here contacts anything.
 * tests/app/noNotion.test.ts fails if this is still used beside a real client or sync.
 * TODO(T-50): wire the real ones and delete this file.
 */
import type { RestoreSync } from '../ports/restore';
import type { SyncRequester } from '../services/taskActions';

const sender: SyncRequester = { afterChange: () => undefined };

/** A restore brings no task from elsewhere. */
const restore: RestoreSync = { beforeRestore: async () => [] };

export const noNotionYet = {
  sender,
  restore,
  /** There is no setup to finish, so the widget does not ask for it. */
  connected: (): boolean => true,
};
