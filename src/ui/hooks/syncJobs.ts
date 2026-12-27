/**
 * A Sync now or an answer to the empty question, from the tap until it is done. It lives beside the
 * screens, so that a sheet opened again and the other place of the question still wait.
 */
import { AccessibilityInfo } from 'react-native';

import type { SyncState } from '../../domain/settings';
import { DOUBLE_TAP_MS } from '../components/useOnce';
import type { Services } from '../services';

export interface Jobs {
  syncing: boolean;
  /** The count of the question being answered; null while none is. */
  answering: number | null;
}

export class SyncJobs {
  private state: Jobs = { syncing: false, answering: null };
  private readonly watchers = new Set<() => void>();
  private said: string | null = null;

  constructor(private readonly sync: Services['sync']) {}

  get = (): Jobs => this.state;

  subscribe = (watcher: () => void) => {
    this.watchers.add(watcher);
    return () => void this.watchers.delete(watcher);
  };

  /** Null while one is already running. */
  async syncNow(): Promise<SyncState | null> {
    if (this.state.syncing) return null;
    this.set({ syncing: true });
    try {
      return await this.sync.syncNow('manual');
    } finally {
      this.set({ syncing: false });
    }
  }

  /**
   * Whether the question is closed afterwards; null for a second answer, which is not passed on.
   * The question is held for a double tap's time, so that nothing moves up under the finger.
   */
  async answer(count: number, remove: boolean): Promise<boolean | null> {
    if (this.state.answering !== null) return null;
    this.set({ answering: count });
    const held = new Promise((resolve) => setTimeout(resolve, DOUBLE_TAP_MS));
    try {
      await this.sync.answerEmpty(remove);
      const { asked } = await this.sync.pending();
      await held;
      return asked === null;
    } finally {
      this.set({ answering: null });
    }
  }

  /** Says each question once, however many places draw it. Null when none is open. */
  announce(message: string | null): void {
    if (message !== null && message !== this.said) {
      AccessibilityInfo.announceForAccessibility(message);
    }
    this.said = message;
  }

  private set(change: Partial<Jobs>): void {
    this.state = { ...this.state, ...change };
    this.watchers.forEach((watcher) => watcher());
  }
}

const jobs = new WeakMap<Services['sync'], SyncJobs>();

export function jobsOf(sync: Services['sync']): SyncJobs {
  const found = jobs.get(sync) ?? new SyncJobs(sync);
  jobs.set(sync, found);
  return found;
}
