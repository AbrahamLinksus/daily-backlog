/** The store's tasks as a value that React can follow. One read serves every screen. */
import { AppState } from 'react-native';

import type { Task } from '../../domain/task';
import type { Services } from '../services';

const RETRY_MS = 1000;

export interface TaskFeed {
  /** Reads the store. Rejects if it cannot. */
  load(): Promise<void>;
  /** The last read, the same array until the next one. */
  read(): Task[];
  subscribe(listener: () => void): () => void;
}

function createFeed(store: Services['store']): TaskFeed {
  const listeners = new Set<() => void>();
  let tasks: Task[] = [];
  let asked = 0;
  let shown = 0;
  let stop: (() => void) | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const read = async () => {
    const turn = (asked += 1);
    const next = await store.all();
    // Any read newer than the one shown counts, also when a still newer one then fails.
    if (turn <= shown) return;
    shown = turn;
    tasks = next;
    listeners.forEach((listener) => listener());
  };
  // A failed read keeps what is shown and is tried once more; after that the next change or
  // return to the app reads again.
  const refresh = (again = true) => {
    clearTimeout(retry);
    void read().catch(() => {
      if (again && stop) retry = setTimeout(() => refresh(false), RETRY_MS);
    });
  };

  const start = () => {
    const unsubscribe = store.subscribe(() => refresh());
    const returned = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(retry);
      unsubscribe();
      returned.remove();
    };
  };

  // Listens before it reads, so that no change can fall between the first read and the screens.
  const load = () => {
    stop ??= start();
    return read();
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    if (!stop) {
      stop = start();
      refresh();
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      stop?.();
      stop = null;
    };
  };

  return { load, read: () => tasks, subscribe };
}

const feeds = new WeakMap<Services['store'], TaskFeed>();

export function taskFeed(store: Services['store']): TaskFeed {
  const feed = feeds.get(store) ?? createFeed(store);
  feeds.set(store, feed);
  return feed;
}
