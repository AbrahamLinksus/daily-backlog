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
  const { syncing } = useSyncExternalStore(jobs.subscribe, jobs.get);
  const tell = useToast();
  const syncNow = async () => {
    const from = clock.now().ms;
    try {
      const result = await jobs.syncNow();
      // Not an older `ok`: a sync that could not start leaves the state before.
      if (result?.kind === 'ok' && result.at >= from) tell(syncText.done);
    } catch {
      tell(connectText.failed);
    }
  };
  return {
    state: useSetting('sync'),
    pending: useSyncPending(),
    now: useNow().ms,
    syncing,
    syncNow,
  };
}
