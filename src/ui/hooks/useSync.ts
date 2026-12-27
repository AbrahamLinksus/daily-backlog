/** The sync as the Notion row shows it, and Sync now. */
import { useSyncExternalStore } from 'react';

import { connectText, syncText } from '../../domain/textSync';
import { useToast } from '../nav/ToastContext';
import { useServices } from '../services';
import { jobsOf } from './syncJobs';
import { useNow } from './useNow';
import { useSetting } from './useSetting';
import { useSyncPending } from './useSyncPending';

export function useSync() {
  const { sync, clock } = useServices();
  const jobs = jobsOf(sync);
  const { syncing, answering } = useSyncExternalStore(jobs.subscribe, jobs.get);
  const tell = useToast();
  const syncNow = async () => {
    const from = clock.now().ms;
    try {
      const result = await jobs.syncNow();
      // Any other state has its own words in the row.
      if (result?.kind !== 'ok') return;
      // An older `ok`: the sync could not start and left the state before.
      if (result.at < from) return tell(connectText.failed);
      // Also `ok` with changes refused or unanswered, which the row then says.
      const left = await sync.pending().catch(() => null);
      if (left?.waiting === 0 && left.failed === 0) tell(syncText.done);
    } catch {
      tell(connectText.failed);
    }
  };
  return {
    state: useSetting('sync'),
    pending: useSyncPending(),
    now: useNow().ms,
    // An answer reads or syncs too, and the state saved meanwhile is not the last word.
    syncing: syncing || answering !== null,
    syncNow,
  };
}
