/** What the open question about an empty Notion counted (LLD §5.3 C). */
import type { SyncState } from '../../domain/settings';
import { stillMissing, type Counted } from './emptyRead';
import type { Pulled } from './pull';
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
