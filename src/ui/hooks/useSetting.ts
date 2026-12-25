import { useEffect, useState } from 'react';

import type { Settings } from '../../domain/settings';
import { useServices, type Services } from '../services';

const RETRY_MS = 1000;

/** The last value read from each store, so that a screen drawn anew starts with it. */
const lastRead = new WeakMap<Services['store'], Partial<Settings>>();

function keptFor(store: Services['store']): Partial<Settings> {
  const kept = lastRead.get(store) ?? {};
  lastRead.set(store, kept);
  return kept;
}

/**
 * One setting, fresh after each change to the store. Undefined until it is first read. A failed
 * read keeps the last value and is tried once more.
 */
export function useSetting<K extends keyof Settings>(key: K): Settings[K] | undefined {
  const { store } = useServices();
  const [read, setRead] = useState<{ key: K; value: Settings[K] }>();
  useEffect(() => {
    let latest = 0;
    let live = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const load = (again = true) => {
      const turn = (latest += 1);
      clearTimeout(retry);
      void store.setting(key).then(
        (value) => {
          if (!live || turn !== latest) return;
          keptFor(store)[key] = value;
          setRead({ key, value });
        },
        () => {
          if (live && again && turn === latest) retry = setTimeout(() => load(false), RETRY_MS);
        },
      );
    };
    const unsubscribe = store.subscribe(() => load());
    load();
    return () => {
      live = false;
      clearTimeout(retry);
      unsubscribe();
    };
  }, [store, key]);
  return read?.key === key ? read.value : keptFor(store)[key];
}
