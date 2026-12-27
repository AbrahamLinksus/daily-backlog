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
  /** The question last read aloud, while one is open. */
  private said: string | null = null;
  /** Whether a line that leads to the open question was read aloud. */
  private pointed = false;

  constructor(private readonly sync: Services['sync']) {}

  get = (): Jobs => this.state;

  subscribe = (watcher: () => void) => {
    this.watchers.add(watcher);
    return () => void this.watchers.delete(watcher);
  };

  /**
   * Null while one is already running, and during an answer: a Sync now then would end a Keep
   * and bring the question straight back.
   */
  async syncNow(): Promise<SyncState | null> {
    if (this.state.syncing || this.state.answering !== null) return null;
    this.set({ syncing: true });
    try {
      return await this.sync.syncNow('manual');
    } finally {
      this.set({ syncing: false });
    }
  }

  /**
   * Whether the question is closed afterwards; null where that is not known, and for an answer
   * that is not taken: a second one, or one while a sync runs, which may change the question.
   * The question is held for a double tap's time, so that nothing moves up under the finger.
   */
  async answer(count: number, remove: boolean): Promise<boolean | null> {
    if (this.state.answering !== null || this.state.syncing) return null;
    this.set({ answering: count });
    const held = new Promise((resolve) => setTimeout(resolve, DOUBLE_TAP_MS));
    try {
      const closed = await this.passOn(count, remove);
      await held;
      return closed;
    } finally {
      this.set({ answering: null });
    }
  }

  /** An answer goes only to the number the owner was asked about (D-88). */
  private async passOn(count: number, remove: boolean): Promise<boolean | null> {
    if ((await this.sync.pending()).asked !== count) return false;
    if ((await this.sync.answerEmpty(remove, count)) === 'changed') return false;
    try {
      return (await this.sync.pending()).asked === null;
    } catch {
      // The answer was taken: nothing may be said to have failed.
      return null;
    }
  }

  /** Says each question once, however many places draw it. Null when none is open. */
  announce(message: string | null): void {
    if (message !== null && message !== this.said) {
      AccessibilityInfo.announceForAccessibility(message);
    }
    this.said = message;
    if (message === null) this.pointed = false;
  }

  /**
   * Says a line that leads to the question: once while it is open, whatever its count, and not after
   * the question itself. It never keeps the question from being said.
   */
  point(words: string): void {
    if (this.said !== null || this.pointed) return;
    this.pointed = true;
    AccessibilityInfo.announceForAccessibility(words);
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
