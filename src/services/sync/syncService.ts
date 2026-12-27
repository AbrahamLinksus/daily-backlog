/** Makes the local store and the Notion database agree (LLD §5). */
import type { SyncState } from '../../domain/settings';
import type { TaskStore } from '../../ports/store';
import type { ActionDrain } from '../drain';
import { errorCode } from '../errorCode';
import type { Publisher } from '../publisher';
import { stillMissing, type Counted } from './emptyRead';
import { SyncLease } from './lease';
import { Pull, type Pulled, type PullDeps, type PullRequest } from './pull';
import { makesPage, Push } from './push';
import { failureState, isReadFailure, unread } from './states';

export type SyncReason = 'open' | 'manual' | 'background' | 'change';

export interface SyncDeps extends PullDeps {
  store: TaskStore;
  drain: Pick<ActionDrain, 'drain'>;
  publisher: Pick<Publisher, 'publish'>;
}

/** When requests are put together, the one that asks for most wins. */
const WEIGHT: Record<SyncReason, number> = { change: 0, open: 1, background: 1, manual: 2 };

/** A change reads everything again when the last read is older than this (LLD §5.4). */
const READ_AGAIN_MS = 60_000;

interface Cycle extends PullRequest {
  reason: SyncReason;
  previous: SyncState;
}

export class SyncService {
  private readonly pull: Pull;
  private readonly push: Push;
  private last: Promise<unknown> = Promise.resolve();
  /** What the open question counted. In memory only: after a restart it is asked again first. */
  private counted: Counted | null = null;
  /** The one sync waiting for its turn. */
  private queued: { reason: SyncReason; result: Promise<SyncState> } | null = null;

  constructor(private readonly d: SyncDeps) {
    this.pull = new Pull(d);
    this.push = new Push(d);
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

  /** The answer to the open question, also when another state has replaced `ask_empty` since. */
  answerEmpty(remove: boolean): Promise<void> {
    return this.inTurn(async () => {
      const asked = await this.d.store.mutate((tx) => tx.sync.mark('asked_empty'));
      const previous = await this.d.store.setting('sync');
      const dataSourceId = await this.d.store.setting('dataSourceId');
      if (asked === null || dataSourceId === null) return;
      const lease = await this.takeLease();
      if (lease && remove) await this.removeAsked(lease, dataSourceId, previous);
      else if (lease) await this.keepAsked(lease);
      // Also without the lease: taps may have been applied.
      await this.d.publisher.publish();
    });
  }

  private async keepAsked(lease: SyncLease): Promise<void> {
    this.counted = null;
    await lease.end({ kind: 'ok', at: this.d.clock.now().ms }, async (tx) => {
      await tx.sync.setMark('asked_empty', null);
      await tx.sync.setMark('kept_empty', 1);
    });
  }

  /** A read that fails removes nothing and leaves the question open. */
  private async removeAsked(lease: SyncLease, dataSourceId: string, previous: SyncState) {
    await this.underLease(
      lease,
      previous,
      async () => {
        const pulled = await this.pull.confirmEmpty({ dataSourceId, lease }, this.counted);
        return this.stateAfter(pulled, previous, false);
      },
      () => previous,
    );
  }

  private inTurn<T>(job: () => Promise<T>): Promise<T> {
    const result = this.last.then(job);
    this.last = result.catch(() => undefined);
    return result;
  }

  private async sync(reason: SyncReason): Promise<SyncState> {
    const previous = await this.d.store.setting('sync');
    const dataSourceId = await this.d.store.setting('dataSourceId');
    if (dataSourceId === null) return { kind: 'not_connected' };
    const lease = await this.takeLease();
    const manual = reason === 'manual';
    const state = lease
      ? await this.cycle({ dataSourceId, lease, manual, reason, previous })
      : previous;
    // Also without a lease: taps may have been applied.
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

  private cycle(cycle: Cycle): Promise<SyncState> {
    return this.underLease(
      cycle.lease,
      cycle.previous,
      async () =>
        (await this.sendsOnly(cycle)) ? this.sendThenRead(cycle) : this.readThenSend(cycle),
      (failure) => failure,
    );
  }

  /**
   * A change that would make a page reads first: a page of the app's own, sent into an emptied
   * Notion, would hide that it was emptied (D-88).
   */
  private async sendsOnly({ reason, lease }: Cycle): Promise<boolean> {
    if (reason !== 'change') return false;
    const queued = await lease.write((tx) => tx.outbox.all());
    // A refused one is not sent by a change.
    return !queued.some((entry) => entry.state !== 'failed' && makesPage(entry));
  }

  private async readThenSend(cycle: Cycle): Promise<SyncState> {
    const { state, reached, read } = await this.read(cycle);
    return reached ? (await this.send(cycle, state, read)).state : state;
  }

  private async sendThenRead(cycle: Cycle): Promise<SyncState> {
    const { state, reached } = await this.send(cycle, cycle.previous, false);
    const fresh =
      state.kind === 'ok' && Math.abs(this.d.clock.now().ms - state.at) <= READ_AGAIN_MS;
    if (!reached || fresh) return state;
    return (await this.read({ ...cycle, previous: state })).state;
  }

  /** `reached`: Notion answers, so sending is worth a try. `read`: the rows came. */
  private async read({ previous, ...request }: Cycle) {
    try {
      const pulled = await this.pull.run(request);
      const state = this.stateAfter(pulled, previous, request.manual);
      // An incomplete read cannot tell that Notion was emptied: nothing new is made after it.
      return { state, reached: true, read: pulled.kind !== 'incomplete' };
    } catch (error) {
      const failure = this.failed(error, previous);
      const reached = isReadFailure(error);
      return { state: reached ? unread(previous) : failure, reached, read: false };
    }
  }

  /**
   * While the question is open a failure leaves its state, so that the screen still shows it.
   * Sending goes by the stored mark (D-88).
   */
  private async send({ dataSourceId, lease, manual }: Cycle, state: SyncState, read: boolean) {
    try {
      await this.push.run({ dataSourceId, lease, manual, state, read });
      return { state, reached: true };
    } catch (error) {
      const failure = this.failed(error, state);
      return { state: state.kind === 'ask_empty' ? state : failure, reached: false };
    }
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
    if (pulled.kind === 'incomplete') return unread(previous);
    if (pulled.kind === 'read') {
      this.counted = null;
      return { kind: 'ok', at: this.d.clock.now().ms };
    }
    if (fresh || !this.counted) this.counted = pulled.counted;
    else this.counted = stillMissing(this.counted, pulled.counted);
    // What Remove takes, which is not what a later read would count.
    return { kind: 'ask_empty', count: this.counted.size };
  }

  private failed(error: unknown, previous: SyncState): SyncState {
    this.d.logger.log('sync.failed', { code: errorCode(error) });
    return failureState(error, previous, this.d.clock.now().ms);
  }
}
