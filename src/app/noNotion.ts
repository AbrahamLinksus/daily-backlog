/**
 * What the app is wired with while Notion is not connected. Nothing here contacts anything.
 * tests/app/noNotion.test.ts fails if this is still used beside a real client or sync.
 * TODO(T-50): wire the real ones and delete this file.
 */
import type { RestoreSync } from '../ports/restore';
import type { SyncRequester } from '../services/taskActions';
import type { Services } from '../ui/services';

const sender: SyncRequester = { afterChange: () => undefined };

/** A restore brings no task from elsewhere. */
const restore: RestoreSync = { beforeRestore: async () => [] };

/** What the screens see: not connected, nothing waiting and no question. */
const sync: Services['sync'] = {
  syncNow: async () => ({ kind: 'not_connected' }),
  answerEmpty: async () => undefined,
  pending: async () => ({ waiting: 0, failed: 0, asked: null }),
  // The Connect Notion sheet then says that it did not work.
  connect: () => Promise.reject(new Error('Notion is not wired')),
  choose: () => Promise.reject(new Error('Notion is not wired')),
  disconnect: async () => undefined,
};

export const noNotionYet = {
  sender,
  restore,
  sync,
  /** There is no setup to finish, so the widget does not ask for it. */
  connected: (): boolean => true,
};
