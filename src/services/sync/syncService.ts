/** Makes the local store and the Notion database agree (LLD §5). */
import {
  KeyVaultError,
  MissingColumnError,
  NoAccessError,
  NotionBusyError,
  NotionError,
  NotionOfflineError,
  StoreBusyError,
} from '../../domain/errors';
import type { SyncState } from '../../domain/settings';
import type { TaskStore } from '../../ports/store';
import type { ActionDrain } from '../drain';
import { errorCode } from '../errorCode';
import type { Publisher } from '../publisher';
import type { Counted } from './emptyRead';
import { LeaseLostError, SyncLease } from './lease';
import { Pull, type Pulled, type PullDeps } from './pull';

export type SyncReason = 'open' | 'manual' | 'background' | 'change';

export interface SyncDeps extends PullDeps {
  store: TaskStore;
  drain: Pick<ActionDrain, 'drain'>;
  publisher: Pick<Publisher, 'publish'>;
}

/** When requests are put together, the one that asks for most wins. */
const WEIGHT: Record<SyncReason, number> = { change: 0, open: 1, background: 1, manual: 2 };

/** Failures that leave the state as it was: there is none for "online, but reading failed". */
const KEEPS_STATE = [NotionError, KeyVaultError, StoreBusyError, LeaseLostError];

export class SyncService {
  private readonly pull: Pull;
  private last: Promise<unknown> = Promise.resolve();
  /** What the open question counted. In memory only: after a restart it is asked again first. */
  private counted: Counted | null = null;
  /** The one sync waiting for its turn. */
  private queued: { reason: SyncReason; result: Promise<SyncState> } | null = null;

  constructor(private readonly d: SyncDeps) {
    this.pull = new Pull(d);
  }

  /** A request made during a sync runs once after it. */
  syncNow(reason: SyncReason): Promise<SyncState> {
    if (this.queued) {
      if (WEIGHT[reason] > WEIGHT[this.queued.reason]) this.queued.reason = reason;
      return this.queued.result;
    }
    const next = { reason, result: Promise.resolve<SyncState>({ kind: 'not_connected' }) };
    next.result = this.inTurn(() => {
      this.queued = null;
      return this.sync(next.reason);
    });
    this.queued = next;
    return next.result;
  }

  /** The answer to `ask_empty`; without that question nothing happens. */
  answerEmpty(remove: boolean): Promise<void> {
    return this.inTurn(async () => {
      const asked = await this.d.store.setting('sync');
      const dataSourceId = await this.d.store.setting('dataSourceId');
      if (asked.kind !== 'ask_empty' || dataSourceId === null) return;
      const lease = await this.takeLease();
      if (lease && remove) await this.removeAsked(lease, dataSourceId, asked);
      else if (lease) await this.keepAsked(lease);
      // Also without the lease: taps may have been applied.
      await this.d.publisher.publish();
    });
  }

  private async keepAsked(lease: SyncLease): Promise<void> {
    this.counted = null;
    const ok: SyncState = { kind: 'ok', at: this.d.clock.now().ms };
    await lease.end(ok, (tx) => tx.sync.setMark('kept_empty', 1));
  }

  /** A read that fails removes nothing and leaves the question open. */
  private async removeAsked(lease: SyncLease, dataSourceId: string, asked: SyncState) {
    await this.underLease(
      lease,
      asked,
      async () => {
        const pulled = await this.pull.confirmEmpty({ dataSourceId, lease }, this.counted);
        return this.stateAfter(pulled, asked, false);
      },
      () => asked,
    );
  }

  private inTurn<T>(job: () => Promise<T>): Promise<T> {
    const result = this.last.then(job);
    this.last = result.catch(() => undefined);
    return result;
  }

  private async sync(reason: SyncReason): Promise<SyncState> {
    const previous = await this.d.store.setting('sync');
    // TODO(T-48): 'change' sends only, and every other reason sends after reading. Either way
    // only what `toSend` gives.
    if (reason === 'change') return previous;
    const dataSourceId = await this.d.store.setting('dataSourceId');
    if (dataSourceId === null) return { kind: 'not_connected' };
    const lease = await this.takeLease();
    const state = lease ? await this.read(lease, dataSourceId, reason, previous) : previous;
    // Also without a read: taps may have been applied.
    await this.d.publisher.publish();
    return state;
  }

  /** Applies recorded taps, then takes the lease. Null when either cannot be done now. */
  private async takeLease(): Promise<SyncLease | null> {
    try {
      await this.d.drain.drain();
      return await SyncLease.take(this.d.store, this.d.clock);
    } catch (error) {
      this.d.logger.log('sync.failed', { code: errorCode(error) });
      return null;
    }
  }

  private read(
    lease: SyncLease,
    dataSourceId: string,
    reason: SyncReason,
    previous: SyncState,
  ): Promise<SyncState> {
    const manual = reason === 'manual';
    return this.underLease(
      lease,
      previous,
      async () => {
        const pulled = await this.pull.run({ dataSourceId, manual, lease });
        return this.stateAfter(pulled, previous, manual);
      },
      (failure) => failure,
    );
  }

  /** Runs under the lease and lets it go, whatever happens. */
  private async underLease(
    lease: SyncLease,
    previous: SyncState,
    work: () => Promise<SyncState>,
    onFailure: (failure: SyncState) => SyncState,
  ): Promise<SyncState> {
    let state = previous;
    let left = previous;
    try {
      state = await work();
    } catch (error) {
      state = onFailure(this.failed(error, previous));
    } finally {
      // A state that cannot be saved leaves the lease to run out.
      left = await lease.end(state).catch((error: unknown) => this.failed(error, previous));
    }
    return left;
  }

  /**
   * `fresh`: the owner asked for this sync and sees the question anew. Otherwise a question not yet
   * resolved keeps what it counted first, also when another state (offline) came in between.
   */
  private stateAfter(pulled: Pulled, previous: SyncState, fresh: boolean): SyncState {
    if (pulled.kind === 'incomplete') return previous;
    if (pulled.kind === 'read') {
      this.counted = null;
      return { kind: 'ok', at: this.d.clock.now().ms };
    }
    if (fresh || !this.counted) this.counted = pulled.counted;
    return { kind: 'ask_empty', count: pulled.counted.size };
  }

  /** The state a failure leaves. What nobody expects is thrown on. */
  private failed(error: unknown, previous: SyncState): SyncState {
    this.d.logger.log('sync.failed', { code: errorCode(error) });
    if (error instanceof MissingColumnError) return { kind: 'missing_column', name: error.column };
    if (error instanceof NoAccessError) return { kind: 'no_access' };
    if (error instanceof NotionBusyError) return { kind: 'busy', until: error.until };
    if (error instanceof NotionOfflineError) {
      const since = previous.kind === 'offline' ? previous.since : this.d.clock.now().ms;
      return { kind: 'offline', since };
    }
    if (KEEPS_STATE.some((kind) => error instanceof kind)) return previous;
    throw error;
  }
}
