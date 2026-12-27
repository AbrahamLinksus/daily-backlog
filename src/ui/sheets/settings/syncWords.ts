/** The sync state as the words of the Notion row. */
import { clockAt } from '../../../domain/dates';
import type { SyncState } from '../../../domain/settings';
import { clockText } from '../../../domain/text';
import { syncText } from '../../../domain/textSync';
import type { SyncPending } from '../../services';

interface Words {
  note: string;
  /** Something the owner has to put right. */
  bad: boolean;
  /** Not read aloud: the age of the last sync changes by the minute. */
  quiet: boolean;
  status?: { text: string; bad: boolean };
}

const plain = (note: string): Words => ({ note, bad: false, quiet: false });
const toFix = (note: string): Words => ({ note, bad: true, quiet: false });

/** Empty for the question, which has its own words. */
function noteOf(state: SyncState, pending: SyncPending | undefined, now: number): Words {
  switch (state.kind) {
    case 'not_connected':
      return plain(syncText.notConnected);
    case 'ok':
      return { ...plain(syncText.synced(state.at, now)), quiet: true };
    case 'offline':
      return plain(pending ? syncText.offline(pending.waiting) : syncText.offlineUncounted);
    case 'read_failed':
      return plain(syncText.readFailed);
    case 'busy':
      return plain(syncText.busy(clockText(clockAt(state.until))));
    case 'no_access':
      return toFix(syncText.noAccess);
    case 'missing_column':
      return toFix(syncText.missingColumn(state.name));
    case 'ask_empty':
      return plain('');
  }
}

/** States whose own words say nothing of changes, although some may wait. */
const SAYS_WAITING: SyncState['kind'][] = ['ok', 'no_access', 'missing_column', 'ask_empty'];

/** Refused changes come before waiting ones. */
function statusOf(state: SyncState, pending: SyncPending | undefined): Words['status'] {
  if (!pending || state.kind === 'not_connected') return undefined;
  if (pending.failed > 0) return { text: syncText.notSent(pending.failed), bad: true };
  if (!SAYS_WAITING.includes(state.kind) || pending.waiting === 0) return undefined;
  return { text: syncText.waiting(pending.waiting), bad: false };
}

export function syncWords(
  state: SyncState | undefined,
  pending: SyncPending | undefined,
  { syncing, now }: { syncing: boolean; now: number },
): Words {
  if (state === undefined) return plain('');
  if (syncing && state.kind !== 'not_connected') return plain(syncText.syncing);
  const status = statusOf(state, pending);
  const words = noteOf(state, pending, now);
  return status ? { ...words, status } : words;
}
