/** What the open question about an empty Notion counted, and its answer (LLD §5.3 C). */
import type { SyncState } from '../../domain/settings';
import type { ClockPort } from '../../ports/clock';
import type { TaskStore } from '../../ports/store';
import { askedCount, stillMissing, type Counted } from './emptyRead';
import type { SyncLease } from './lease';
import type { Pull, Pulled } from './pull';
import { unread } from './states';

/** In memory only: after a restart it is asked again first. */
export class Asked {
  counted: Counted | null = null;

  /**
   * The state a read leaves. `fresh`: the owner asked for this sync and sees the question anew.
   * Otherwise a question not yet resolved keeps what it counted first, also when another state
   * (offline) came in between.
   */
  stateAfter(pulled: Pulled, previous: SyncState, fresh: boolean, now: number): SyncState {
    if (pulled.kind === 'incomplete') return unread(previous);
    if (pulled.kind === 'read') {
      this.counted = null;
      return { kind: 'ok', at: now };
    }
    if (fresh || !this.counted) this.counted = pulled.counted;
    else this.counted = stillMissing(this.counted, pulled.counted);
    // What Remove takes, which is not what a later read would count.
    return { kind: 'ask_empty', count: this.counted.size };
  }
}

interface AnswerDeps {
  store: TaskStore;
  clock: ClockPort;
  pull: Pull;
  asked: Asked;
}

interface Given {
  remove: boolean;
  /** The number the owner was asked about. */
  count: number;
  dataSourceId: string;
  lease: SyncLease;
  previous: SyncState;
}

/** `done`: the question was answered. `state`: what the answer leaves. */
interface Answered {
  state: SyncState;
  done: boolean;
}

async function keep(d: AnswerDeps, { lease, count, previous }: Given): Promise<Answered> {
  const { day } = d.clock.now();
  // Notion was not asked, so no `ok`. The question's own state goes; the next sync says the rest.
  const state: SyncState = previous.kind === 'ask_empty' ? { kind: 'read_failed' } : previous;
  const kept = await lease.write(async (tx) => {
    if ((await askedCount(tx, day, d.asked.counted)) !== count) return false;
    await tx.sync.setMark('asked_empty', null);
    await tx.sync.setMark('kept_empty', 1);
    await tx.setSetting('sync', state);
    return true;
  });
  if (!kept) return { state: previous, done: false };
  d.asked.counted = null;
  return { state, done: true };
}

/** A read that fails removes nothing and leaves the question open. */
async function remove(d: AnswerDeps, given: Given): Promise<Answered> {
  const pulled = await d.pull.confirmEmpty(given, d.asked.counted, given.count);
  if (!pulled) return { state: given.previous, done: false };
  const state = d.asked.stateAfter(pulled, given.previous, false, d.clock.now().ms);
  // An incomplete read, or a question asked anew, has removed and answered nothing.
  return { state, done: pulled.kind === 'read' };
}

export const answerAsked = (d: AnswerDeps, given: Given): Promise<Answered> =>
  given.remove ? remove(d, given) : keep(d, given);
