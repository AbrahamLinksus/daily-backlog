/** The sync a restore does first, and the done tasks only Notion still has (LLD §10.4). */
import { rangeStart } from '../../domain/backup/format';
import { wallClock, type Day } from '../../domain/dates';
import {
  MissingColumnError,
  NoAccessError,
  NotionBusyError,
  NotionDataError,
  NotionOfflineError,
  NotionUnavailableError,
  SyncRunningError,
} from '../../domain/errors';
import type { SyncState } from '../../domain/settings';
import { readFields, type RemoteTask } from '../../domain/sync/mapping';
import type { Task } from '../../domain/task';
import type { ClockPort } from '../../ports/clock';
import type { NotionApi } from '../../ports/notion';
import type { RestoreSync } from '../../ports/restore';
import type { TaskStore } from '../../ports/store';
import { connectedTo } from './connect';
import type { SyncService } from './syncService';

interface RestoreSyncDeps {
  store: TaskStore;
  notion: Pick<NotionApi, 'queryRange'>;
  sync: Pick<SyncService, 'syncNow'>;
  clock: ClockPort;
}

/** Named in the errors in place of a request's path. */
const AT = 'restore';

/** What a restore stops with, for a sync that did not get through. */
const STOPS: Partial<Record<SyncState['kind'], (state: SyncState) => Error>> = {
  offline: () => new NotionOfflineError(AT),
  no_access: () => new NoAccessError(AT),
  missing_column: (s) => new MissingColumnError(s.kind === 'missing_column' ? s.name : ''),
  busy: (s) => new NotionBusyError(AT, s.kind === 'busy' ? s.until : 0),
  read_failed: () => new NotionUnavailableError(AT, null, 'read_failed'),
};

/** `ok` from before this sync began: another sync held the lease, and nothing was read. */
function requireSynced(state: SyncState, startedMs: number): void {
  const stop = STOPS[state.kind];
  if (stop) throw stop(state);
  if (state.kind === 'ok' && state.at < startedMs) {
    throw new SyncRunningError('A sync is already running.');
  }
}

/** A row as a task. The page's id stands for the phone's, which the row does not have. */
const taskOf = ({ pageId, createdMs, fields }: RemoteTask): Task => ({
  ...readFields(fields, null, wallClock),
  id: pageId,
  notionPageId: pageId,
  createdAt: createdMs,
  snoozedUntil: null,
});

export class SyncBeforeRestore implements RestoreSync {
  constructor(private readonly d: RestoreSyncDeps) {}

  async beforeRestore(doneSince: Day): Promise<Task[]> {
    const dataSourceId = await connectedTo(this.d.store);
    if (dataSourceId === null) return [];
    const startedMs = this.d.clock.now().ms;
    const state = await this.d.sync.syncNow('open');
    await this.requireRead();
    requireSynced(state, startedMs);
    return this.leftThePhone(dataSourceId, doneSince);
  }

  /** A lease still held is another sync's: ours read nothing, and the state is an old one. */
  private async requireRead(): Promise<void> {
    const until = await this.d.store.view((view) => view.sync.mark('lease'));
    if (until !== null && until > this.d.clock.now().ms) {
      throw new SyncRunningError('A sync is already running.');
    }
  }

  /** Done from `doneSince` on, but before the range the phone keeps. */
  private async leftThePhone(dataSourceId: string, doneSince: Day): Promise<Task[]> {
    const before = rangeStart(this.d.clock.now().day);
    if (doneSince >= before) return [];
    const { rows, complete } = await this.d.notion.queryRange(dataSourceId, doneSince, before);
    // With some missing, the restore would make those a second time.
    if (!complete) throw new NotionDataError(AT);
    const held = new Set((await this.d.store.all()).map((task) => task.notionPageId));
    return rows
      .filter((row) => !held.has(row.pageId))
      .map(taskOf)
      .filter((task) => task.title !== '');
  }
}
