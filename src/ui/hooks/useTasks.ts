import { useSyncExternalStore } from 'react';

import type { Task } from '../../domain/task';
import { useServices } from '../services';
import { taskFeed } from './taskFeed';

/** Every task, fresh after each change to the store. The app's start has read them once. */
export function useTasks(): Task[] {
  const feed = taskFeed(useServices().store);
  return useSyncExternalStore(feed.subscribe, feed.read);
}
