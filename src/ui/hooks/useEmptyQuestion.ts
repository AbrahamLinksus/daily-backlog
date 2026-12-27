/** The open question about an empty Notion, and its two answers (LLD §5.3 C). */
import { useEffect, useSyncExternalStore } from 'react';

import type { SyncState } from '../../domain/settings';
import { saveFailedText } from '../../domain/text';
import { emptyNotionText } from '../../domain/textSync';
import { useToast } from '../nav/ToastContext';
import { useServices, type SyncPending } from '../services';
import { jobsOf } from './syncJobs';
import { useSetting } from './useSetting';
import { useSyncPending } from './useSyncPending';

/** Null for none, undefined while that is not known yet. */
function openCount(state: SyncState | undefined, pending: SyncPending | undefined) {
  if (state === undefined) return undefined;
  if (state.kind === 'not_connected') return null;
  // Open is the stored mark, not the state (LLD §5.3 C); the state serves until the mark is read.
  const asked = pending ? pending.asked : state.kind === 'ask_empty' ? state.count : undefined;
  return asked === 0 ? null : asked;
}

export function useEmptyQuestion() {
  const { sync } = useServices();
  const jobs = jobsOf(sync);
  const { answering, syncing } = useSyncExternalStore(jobs.subscribe, jobs.get);
  const tell = useToast();
  const open = openCount(useSetting('sync'), useSyncPending());
  const count = answering ?? open;
  const message = typeof count === 'number' ? emptyNotionText.question(count) : count;

  useEffect(() => {
    if (message !== undefined) jobs.announce(message);
  }, [jobs, message]);

  if (typeof count !== 'number' || !message) return null;
  const answer = async (remove: boolean) => {
    const failed = remove ? emptyNotionText.notRemoved : saveFailedText;
    try {
      if ((await jobs.answer(count, remove)) === false) tell(failed);
    } catch {
      tell(failed);
    }
  };
  return {
    message,
    busy: answering !== null || syncing,
    onKeep: () => answer(false),
    onRemove: () => answer(true),
  };
}
