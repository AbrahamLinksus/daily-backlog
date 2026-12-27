/** The reading half of a sync (LLD §5.4): Notion's rows, then the tasks that were not among them. */
import { rangeStart } from '../../domain/backup/format';
import type { Day } from '../../domain/dates';
import type { RemoteTask } from '../../domain/sync/mapping';
import type { ClockPort } from '../../ports/clock';
import type { Logger } from '../../ports/logger';
import type { IdPort } from '../../ports/native';
import type { NotionApi } from '../../ports/notion';
import type { TaskTx } from '../../ports/store';
import { countTasks, removeCounted, type Counted } from './emptyRead';
import type { SyncLease } from './lease';
import { applyAnswer, askPages, missingTasks, type Checked, type ReadRange } from './missing';
import { applyRows } from './rows';

export interface PullDeps {
  notion: NotionApi;
  clock: ClockPort;
  logger: Logger;
  ids: IdPort;
}

/** `incomplete`: not every row could be read, so nothing counts as synced. */
export type Pulled =
  { kind: 'read' } | { kind: 'incomplete' } | { kind: 'ask_empty'; counted: Counted };

interface Read {
  rows: RemoteTask[];
  complete: boolean;
}

export interface PullRequest {
  dataSourceId: string;
  /** Sync now: the question about an empty Notion is asked again after Keep. */
  manual: boolean;
  lease: SyncLease;
}

export class Pull {
  /** Pages whose last check failed, the longest ago first. In memory only. */
  private readonly failed = new Set<string>();

  constructor(private readonly d: PullDeps) {}

  async run({ dataSourceId, manual, lease }: PullRequest): Promise<Pulled> {
    const since = rangeStart(this.d.clock.now().day);
    const read = await this.query(dataSourceId, since);
    const stop = await lease.write((tx) => this.rows(tx, read, since, manual));
    if (stop) return stop;
    await this.missing(dataSourceId, since, read.rows, lease);
    return { kind: 'read' };
  }

  /**
   * Remove was answered. Notion is read again: only if it still has no rows does anything go, and
   * only of what the question counted. Null: that is not known any more, so it is asked again.
   */
  async confirmEmpty(
    { dataSourceId, lease }: Omit<PullRequest, 'manual'>,
    counted: Counted | null,
  ): Promise<Pulled> {
    const since = rangeStart(this.d.clock.now().day);
    const read = await this.query(dataSourceId, since);
    if (!read.complete) return { kind: 'incomplete' };
    return lease.write(async (tx): Promise<Pulled> => {
      if (read.rows.length > 0) {
        await this.rows(tx, read, since, false);
      } else if (counted) {
        await removeCounted(tx, counted, since);
      } else {
        const now = await countTasks(tx, since);
        if (now.size > 0) return { kind: 'ask_empty', counted: now };
      }
      return { kind: 'read' };
    });
  }

  private async query(dataSourceId: string, since: Day): Promise<Read> {
    const read = await this.d.notion.queryRange(dataSourceId, since);
    if (!read.complete) this.d.logger.log('sync.incomplete', { count: read.rows.length });
    return read;
  }

  /** Null when the missing tasks are to be looked at: only after a complete read. */
  private async rows(tx: TaskTx, read: Read, since: Day, manual: boolean): Promise<Pulled | null> {
    if (read.rows.length > 0) await tx.sync.setMark('kept_empty', null);
    else if (read.complete) {
      const counted = await countTasks(tx, since);
      if (counted.size > 0) return this.emptied(tx, counted, manual);
    }
    await applyRows(tx, read.rows, this.context());
    return read.complete ? null : { kind: 'incomplete' };
  }

  /** Nothing is changed. After Keep only Sync now asks again. */
  private async emptied(tx: TaskTx, counted: Counted, manual: boolean): Promise<Pulled> {
    if (!manual && (await tx.sync.mark('kept_empty')) !== null) return { kind: 'read' };
    await tx.sync.setMark('kept_empty', null);
    return { kind: 'ask_empty', counted };
  }

  private async missing(dataSourceId: string, since: Day, rows: RemoteTask[], lease: SyncLease) {
    const seen = new Set(rows.map((row) => row.pageId));
    const context = { ...this.d, failed: this.failed };
    const { left, toAsk } = await lease.write((tx) => missingTasks(tx, seen, since, context));
    const { checked, stopped } = await askPages(context, toAsk);
    await this.apply([...left, ...checked], { dataSourceId, since }, lease);
    if (stopped) throw stopped;
  }

  private async apply(
    all: Checked[],
    read: Pick<ReadRange, 'dataSourceId' | 'since'>,
    lease: SyncLease,
  ): Promise<void> {
    if (all.length === 0) return;
    const range = { ...read, ...this.context(), now: this.d.clock.now().ms };
    await lease.write(async (tx) => {
      for (const one of all) await applyAnswer(tx, one, range);
    });
  }

  private context() {
    const { notion, ids, logger } = this.d;
    return { skewMs: notion.skewMs(), ids, logger };
  }
}
