/** The syncs that nobody waits for on screen: after a change, and on opening (LLD §5.4). */
import type { Logger } from '../ports/logger';
import { errorCode } from '../services/errorCode';
import type { SyncReason, SyncService } from '../services/sync/syncService';
import type { SyncRequester } from '../services/taskActions';

/** After the last change, so that ticks made one after the other make one sync (LLD §5.4). */
export const CHANGE_WAIT_MS = 1000;

type Sync = Pick<SyncService, 'syncNow'>;
type Log = Pick<Logger, 'log'>;

/** Never rejects: a sync that fails unexpectedly is logged, and the next one tries again. */
export async function quietSync(sync: Sync, logger: Log, reason: SyncReason): Promise<void> {
  try {
    await sync.syncNow(reason);
  } catch (error) {
    logger.log('sync.failed', { code: errorCode(error) });
  }
}

export class ChangeSync implements SyncRequester {
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Starts the sync that is waiting; null when none is. */
  private start: (() => void) | null = null;
  private latest: Promise<void> = Promise.resolve();

  constructor(
    private readonly sync: Sync,
    private readonly logger: Log,
  ) {}

  afterChange(): void {
    clearTimeout(this.timer);
    if (!this.start) this.latest = this.planned();
    this.timer = setTimeout(() => this.start?.(), CHANGE_WAIT_MS);
  }

  /** Resolves once the sync asked for last is over; at once if none was. */
  settled(): Promise<void> {
    return this.latest;
  }

  private planned(): Promise<void> {
    return new Promise((resolve) => {
      this.start = () => {
        this.start = null;
        void quietSync(this.sync, this.logger, 'change').then(resolve);
      };
    });
  }
}
