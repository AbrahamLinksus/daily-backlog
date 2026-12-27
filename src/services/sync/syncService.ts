/** Makes the local store and the Notion database agree (LLD §5). */
import type { SyncState } from '../../domain/settings';
import type { DataSource } from '../../ports/notion';
import { errorCode } from '../errorCode';
import type { Publisher } from '../publisher';
import { connectedTo, Connection, type ConnectionDeps } from './connect';
import { answerAsked, Asked } from './asked';
import { LeaseWait, SyncLease } from './lease';
import { readPending } from './pending';
import { Pull, type PullDeps, type PullRequest } from './pull';
import { makesPage, Push } from './push';
import { failureState, isReadFailure, unread } from './states';

export type SyncReason = 'open' | 'manual' | 'background' | 'change';

export interface SyncDeps extends PullDeps, ConnectionDeps {
  logger: PullDeps['logger'];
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

/**
 * A change that would make a page reads first: a page of the app's own, sent into an emptied
 * Notion, would hide that it was emptied (D-88).
 */
async function sendsOnly({ reason, lease }: Cycle): Promise<boolean> {
  if (reason !== 'change') return false;
  const queued = await lease.write((tx) => tx.outbox.all());
  // A refused one is not sent by a change.
  return !queued.some((entry) => entry.state !== 'failed' && makesPage(entry));
}

/** Applies recorded taps, then takes the lease. Null when either cannot be done now. */
async function takeLease(d: SyncDeps): Promise<SyncLease | null> {
  try {
    await d.drain.drain();
    return await SyncLease.take(d.store, d.clock);
  } catch (error) {
    d.logger.log('sync.failed', { code: errorCode(error) });
    return null;
  }
}

/** For work after the connection is saved: a failure is logged and does not undo it. */
const logFailure =
  (d: SyncDeps) =>
  (error: unknown): void => {
    d.logger.log('sync.failed', { code: errorCode(error) });
  };

/** Logs a failure and gives the state it leaves. */
function failed(d: SyncDeps, error: unknown, previous: SyncState): SyncState {
  d.logger.log('sync.failed', { code: errorCode(error) });
  return failureState(error, previous, d.clock.now().ms);
}

export class SyncService {
  private readonly pull: Pull;
  private readonly push: Push;
  private readonly connection: Connection;
  private last: Promise<unknown> = Promise.resolve();
  private readonly asked = new Asked();
  private readonly leaseWait = new LeaseWait();
  /** The one sync waiting for its turn. */
  private queued: { reason: SyncReason; result: Promise<SyncState> } | null = null;

  constructor(private readonly d: SyncDeps) {
    this.pull = new Pull(d);
    this.push = new Push(d);
    this.connection = new Connection(d);
  }

  /** Checks the key and lists its databases. Throws `NoAccessError`; saves nothing. */
  connect(key: string): Promise<DataSource[]> {
    return this.connection.connect(key);
  }

  /**
   * Saves the connection and syncs. The count is the tasks on the phone then. Throws
   * `OldDatabaseGoneError` when the database in use is gone: after the owner's yes, call it again
   * with `keepAll`.
   */
  async choose(ds: DataSource, answer: { keepAll?: boolean } = {}): Promise<{ count: number }> {
    const changed = await this.connection.choose(ds, answer);
    const failed = logFailure(this.d);
    if (changed) {
      this.asked.counted = null;
      // At once, so that the widget and the reminders drop the removed tasks before the sync.
      await this.d.publisher.publish().catch(failed);
    }
    await this.syncNow('open').catch(failed);
    return { count: (await this.d.store.all()).length };
  }

  /** Forgets the key and keeps the tasks. */
  async disconnect(): Promise<void> {
    await this.connection.disconnect();
    this.asked.counted = null;
    await this.d.publisher.publish();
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

  /**
   * The answer to the open question, also when another state has replaced `ask_empty` since. It is
   * taken only for the number the owner was asked about (D-88). 'changed': nothing was done.
   * Keep reads nothing, so a sync follows it and says how things stand.
   */
  async answerEmpty(remove: boolean, count: number): Promise<'done' | 'changed'> {
    const answer = await this.inTurn(async () => {
      if ((await this.pending()).asked !== count) return 'changed';
      const lease = await takeLease(this.d);
      const answer = lease ? await this.answer(lease, remove, count) : 'changed';
      // Also without the lease: taps may have been applied.
      await this.d.publisher.publish();
      return answer;
    });
    if (answer === 'done' && !remove) await this.syncNow('open').catch(logFailure(this.d));
    return answer;
  }

  pending() {
    return readPending(this.d.store, this.d.clock, this.asked.counted);
  }

  /** The connection is read under the lease: it may have changed while the lease was taken. */
  private async answer(lease: SyncLease, remove: boolean, count: number) {
    const previous = await this.d.store.setting('sync');
    const dataSourceId = await connectedTo(this.d.store);
    let done = false;
    if (dataSourceId === null) await lease.end(previous);
    else {
      const { pull, asked } = this;
      const work = async () => {
        const given = { remove, count, dataSourceId, lease, previous };
        const answered = await answerAsked({ ...this.d, pull, asked }, given);
        done = answered.done;
        return answered.state;
      };
      await this.underLease(lease, previous, work, () => previous);
    }
    return done ? 'done' : 'changed';
  }

  private inTurn<T>(job: () => Promise<T>): Promise<T> {
    const result = this.last.then(job);
    this.last = result.catch(() => undefined);
    return result;
  }

  private async sync(reason: SyncReason): Promise<SyncState> {
    if ((await connectedTo(this.d.store)) === null) {
      await this.connection.dropUnusedKey();
      return { kind: 'not_connected' };
    }
    const lease = await takeLease(this.d);
    const again = () => void this.syncNow(reason).catch(logFailure(this.d));
    await this.leaseWait.follow(lease, this.d, again);
    // Read under the lease: the connection may have changed while it was taken.
    const previous = await this.d.store.setting('sync');
    const dataSourceId = await connectedTo(this.d.store);
    const manual = reason === 'manual';
    let state = previous;
    if (lease && dataSourceId === null) state = await lease.end(previous);
    else if (lease && dataSourceId !== null) {
      state = await this.cycle({ dataSourceId, lease, manual, reason, previous });
    }
    // Also without a lease: taps may have been applied.
    await this.d.publisher.publish();
    return state;
  }

  private cycle(cycle: Cycle): Promise<SyncState> {
    return this.underLease(
      cycle.lease,
      cycle.previous,
      async () => ((await sendsOnly(cycle)) ? this.sendThenRead(cycle) : this.readThenSend(cycle)),
      (failure) => failure,
    );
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
      const now = this.d.clock.now().ms;
      const state = this.asked.stateAfter(pulled, previous, request.manual, now);
      // An incomplete read cannot tell that Notion was emptied: nothing new is made after it.
      return { state, reached: true, read: pulled.kind !== 'incomplete' };
    } catch (error) {
      const failure = failed(this.d, error, previous);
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
      const failure = failed(this.d, error, state);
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
      state = onFailure(failed(this.d, error, previous));
    } finally {
      // A state that cannot be saved leaves the lease to run out.
      left = await lease.end(state).catch((error: unknown) => failed(this.d, error, previous));
    }
    return left;
  }
}
