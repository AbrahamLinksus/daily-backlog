/** The row in `meta` that stops two syncs overlapping, also across instances (LLD §5.4). */
import type { SyncState } from '../../domain/settings';
import type { ClockPort } from '../../ports/clock';
import type { TaskStore, TaskTx } from '../../ports/store';

const LEASE_MS = 120_000;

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

  /**
   * Saves the state and lets go, in one transaction. A lease that was lost changes nothing, and
   * the answer is then the state the other sync has left.
   */
  async end(state: SyncState, work?: (tx: TaskTx) => Promise<void>): Promise<SyncState> {
    return this.store.mutate(async (tx) => {
      if ((await tx.sync.mark('lease')) !== this.until) return tx.getSetting('sync');
      await work?.(tx);
      await tx.setSetting('sync', state);
      await tx.sync.setMark('lease', null);
      return state;
    });
  }
}
