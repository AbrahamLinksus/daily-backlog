/** The row in `meta` that stops two syncs overlapping, also across instances (LLD §5.4). */
import type { SyncState } from '../../domain/settings';
import type { ClockPort } from '../../ports/clock';
import type { Logger } from '../../ports/logger';
import type { TaskStore, TaskTx } from '../../ports/store';

/**
 * Over the longest single request by more than a minute. That is about 176 s: 7 tries of 15 s (3
 * answered 429 and 4 retried), 9 s between retries, 60 s asked by Notion and the gaps.
 */
export const LEASE_MS = 240_000;

/** The lease ran out and another sync took it: this one writes and asks nothing more. */
export class LeaseLostError extends Error {
  override name = 'LeaseLostError';
}

/** The expiry written is also what tells this holder's lease from a later one. */
export class SyncLease {
  private constructor(
    private readonly store: TaskStore,
    private readonly clock: ClockPort,
    private until: number,
  ) {}

  /** Null while another sync holds it. An expiry further off than a lease is a clock set back. */
  static async take(store: TaskStore, clock: ClockPort): Promise<SyncLease | null> {
    const until = await store.mutate(async (tx) => {
      const held = await tx.sync.mark('lease');
      const now = clock.now().ms;
      if (held !== null && held > now && held <= now + LEASE_MS) return null;
      await tx.sync.setMark('lease', now + LEASE_MS);
      return now + LEASE_MS;
    });
    return until === null ? null : new SyncLease(store, clock, until);
  }

  /** One transaction, only while the lease is still this one; it is renewed in passing. */
  async write<T>(work: (tx: TaskTx) => Promise<T>): Promise<T> {
    const next = this.clock.now().ms + LEASE_MS;
    const result = await this.store.mutate(async (tx) => {
      if ((await tx.sync.mark('lease')) !== this.until) throw new LeaseLostError();
      await tx.sync.setMark('lease', next);
      const value = await work(tx);
      return value;
    });
    this.until = next;
    return result;
  }

  /** Before each request, so that none can outlast the lease. */
  renew(): Promise<void> {
    return this.write(async () => {});
  }

  /**
   * Saves the state and lets go, in one transaction. A lease that was lost changes nothing, and
   * the answer is then the state the other sync has left.
   */
  async end(state: SyncState, work?: (tx: TaskTx) => Promise<void>): Promise<SyncState> {
    return this.store.mutate(async (tx) => {
      if ((await tx.sync.mark('lease')) !== this.until) return tx.getSetting('sync');
      await work?.(tx);
      // The number of an open question outlives the state, which a failed sync replaces.
      if (state.kind === 'ask_empty' && (await tx.sync.mark('asked_empty')) !== null) {
        await tx.sync.setMark('asked_empty', state.count);
      }
      await tx.setSetting('sync', state);
      await tx.sync.setMark('lease', null);
      return state;
    });
  }
}

/** One more try when a held lease runs out: the process that held it may have been ended. */
export class LeaseWait {
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** `lease`: what this sync got; null while another holds it. */
  async follow(
    lease: SyncLease | null,
    d: { store: TaskStore; clock: ClockPort; logger: Pick<Logger, 'log'> },
    again: () => void,
  ): Promise<void> {
    if (lease) return clearTimeout(this.timer);
    const until = await d.store.view((view) => view.sync.mark('lease'));
    const wait = until === null ? 0 : until - d.clock.now().ms;
    if (wait <= 0 || wait > LEASE_MS) return;
    d.logger.log('sync.lease_held');
    clearTimeout(this.timer);
    this.timer = setTimeout(again, wait + 1);
  }
}
