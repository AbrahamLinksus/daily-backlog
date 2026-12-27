/** What the sync has not finished, fresh after each change to the store and after each job. */
import { useEffect, useState } from 'react';

import { useServices, type Services, type SyncPending } from '../services';
import { jobsOf } from './syncJobs';

const RETRY_MS = 1000;

/** The last answer, so that a screen drawn anew starts with it. */
const lastRead = new WeakMap<Services['sync'], SyncPending>();

/** Undefined until first read. A failed read keeps the last answer and is tried once more. */
export function useSyncPending(): SyncPending | undefined {
  const { sync, store } = useServices();
  const [read, setRead] = useState(() => lastRead.get(sync));
  useEffect(() => {
    let latest = 0;
    let live = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const load = (again = true) => {
      const turn = (latest += 1);
      clearTimeout(retry);
      void sync.pending().then(
        (value) => {
          if (!live || turn !== latest) return;
          lastRead.set(sync, value);
          setRead(value);
        },
        () => {
          if (live && again && turn === latest) retry = setTimeout(() => load(false), RETRY_MS);
        },
      );
    };
    const unsubscribe = store.subscribe(() => load());
    // A sync or an answer may change the question without writing to the store.
    const unwatch = jobsOf(sync).subscribe(() => load());
    load();
    return () => {
      live = false;
      clearTimeout(retry);
      unsubscribe();
      unwatch();
    };
  }, [sync, store]);
  return read;
}
