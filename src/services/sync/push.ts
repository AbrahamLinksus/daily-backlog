/** The sending half of a sync (LLD §5.4): the outbox in the order its changes began. */
import {
  MissingColumnError,
  NotionDataError,
  NotionRequestError,
  NotionUnavailableError,
} from '../../domain/errors';
import { rangeStart } from '../../domain/backup/format';
import type { SyncState } from '../../domain/settings';
import { COLUMNS, type RemoteTask } from '../../domain/sync/mapping';
import type { OutboxEntry, TaskTx } from '../../ports/store';
import { errorCode } from '../errorCode';
import { emptyReadTasks, toSend } from './emptyRead';
import type { SyncLease } from './lease';
import type { PullDeps } from './pull';
import { createJob, isGone, trashJob, updateJob, type Job, type JobContext } from './pushJobs';
import { created, linkFound, sendFailed, trashed, updated } from './pushResults';
import { createdSince, mayHaveArrived, sentTitle } from './rows';

export interface PushRequest {
  dataSourceId: string;
  lease: SyncLease;
  /** As it was before the send. */
  state: SyncState;
  /** This sync has read Notion, so that a new page cannot hide that it was emptied. */
  read: boolean;
  /** Sync now: changes that Notion refused are tried again. */
  manual: boolean;
}

/** Trouble with one change, such as a time limit: the others are still sent. */
const isOfOne = (error: unknown): boolean =>
  [NotionUnavailableError, NotionRequestError, NotionDataError].some(
    (kind) => error instanceof kind,
  );

/** Whether sending it can put a page among Notion's rows that was not there. */
export const makesPage = (entry: OutboxEntry): boolean =>
  entry.op === 'create' || (entry.op === 'update' && entry.full);

/** After this many changes in a row without an answer, the rest wait for the next sync. */
const MOST_UNANSWERED = 2;

/** Those that got no answer go last, the longest ago first: they must not hold the rest back. */
const inSendOrder = (queued: OutboxEntry[]): OutboxEntry[] =>
  [...queued].sort((a, b) => (a.nextTryAt ?? 0) - (b.nextTryAt ?? 0));

export class Push {
  constructor(private readonly d: PullDeps) {}

  async run(request: PushRequest): Promise<void> {
    const queued = await request.lease.write((tx) => tx.outbox.all());
    if (queued.length === 0) return;
    // Sending is paused: a create with a column missing would be saved and not be readable.
    if (request.state.kind === 'missing_column') await this.checkColumns(request);
    let unanswered = 0;
    for (const entry of inSendOrder(queued)) {
      if (entry.state === 'failed' && !request.manual) continue;
      const answered = await this.one(entry.taskId, request);
      // Held back: says nothing about whether Notion answers.
      if (answered === null) continue;
      await this.noteAnswer(entry, answered, request);
      unanswered = answered ? 0 : unanswered + 1;
      if (unanswered >= MOST_UNANSWERED) return;
    }
  }

  /** `next_try_at` holds when a change last got no answer. */
  private async noteAnswer(sent: OutboxEntry, answered: boolean, { lease }: PushRequest) {
    // Answered and never noted: nothing to change.
    if (answered && sent.nextTryAt === null) return;
    const { taskId } = sent;
    const nextTryAt = answered ? null : this.d.clock.now().ms;
    await lease.write(async (tx) => {
      const entry = await tx.outbox.get(taskId);
      if (entry) await tx.outbox.update({ ...entry, nextTryAt });
    });
  }

  /** False when Notion did not answer, null when nothing was asked of it. */
  private async one(taskId: string, request: PushRequest): Promise<boolean | null> {
    try {
      // At most: looked for, made, and then given what the create could not carry.
      for (let turn = 0; turn < 3; turn += 1) {
        const more = await this.step(taskId, request);
        if (more === null && turn === 0) return null;
        if (!more) break;
      }
      return true;
    } catch (error) {
      if (!isOfOne(error)) throw error;
      this.d.logger.log('sync.send_failed', { id: taskId, code: errorCode(error) });
      return !(error instanceof NotionUnavailableError);
    }
  }

  /**
   * One request for the change as it is now. True when the task has more to send at once, null when
   * the change is held back.
   */
  private async step(taskId: string, request: PushRequest): Promise<boolean | null> {
    // This write also renews the lease, just before the request.
    const entry = await request.lease.write((tx) => this.sendable(tx, taskId));
    if (!entry) return null;
    // Also before an earlier create is looked for: a page linked now would count as known.
    if (!request.read && makesPage(entry) && (await this.atRisk(request))) return null;
    if (entry.pageId === null && mayHaveArrived(entry)) return this.find(entry, request);
    if (entry.op === 'create') return this.create(taskId, request);
    if (entry.op === 'trash') return this.trash(entry, request);
    return this.update(entry, request);
  }

  /** While the question about an empty Notion is open, only restored tasks go (D-87, D-88). */
  private async sendable(tx: TaskTx, taskId: string) {
    const entry = await tx.outbox.get(taskId);
    const asked = (await tx.sync.mark('asked_empty')) !== null;
    return entry ? toSend([entry], asked)[0] : undefined;
  }

  /** Whether the phone has tasks that a read could still find to be gone. */
  private async atRisk({ lease }: PushRequest): Promise<boolean> {
    const since = rangeStart(this.d.clock.now().day);
    return lease.write(async (tx) => (await emptyReadTasks(tx, since)).length > 0);
  }

  private async create(taskId: string, request: PushRequest): Promise<boolean> {
    const job = await request.lease.write((tx) => createJob(tx, taskId, this.context(request)));
    return job ? this.sendCreate(job, request) : false;
  }

  private async sendCreate(job: Job, request: PushRequest): Promise<boolean> {
    const row = await this.request(job, request, () =>
      this.d.notion.createPage(request.dataSourceId, job.columns),
    );
    return request.lease.write((tx) => created(tx, job, row, this.d.notion.skewMs()));
  }

  private async update(entry: OutboxEntry, request: PushRequest): Promise<boolean> {
    const page = await this.page(entry.pageId ?? '', request);
    const job = await request.lease.write(async (tx) => {
      // Restored while the page was read: it may make a page now, so it is judged anew (D-88).
      const restored = !entry.full && (await tx.outbox.get(entry.taskId))?.full === true;
      return restored ? 'again' : updateJob(tx, entry.taskId, page, this.context(request));
    });
    if (job === null || job === 'again') return job === 'again';
    if (job === 'no_columns') {
      await this.checkColumns(request);
      return false;
    }
    if (job.op === 'create') return this.sendCreate(job, request);
    // A restored task also comes out of the trash.
    const row = await this.sendUpdate(job, request, job.full ? false : undefined);
    return request.lease.write((tx) => updated(tx, job, row, this.d.notion.skewMs()));
  }

  private async trash(entry: OutboxEntry, request: PushRequest): Promise<boolean> {
    const { taskId, pageId } = entry;
    // Without a page there is nothing to trash.
    const page = pageId === null ? 'not_found' : await this.page(pageId, request);
    const gone = page === 'not_found' || isGone(page, request.dataSourceId) || page.inTrash;
    const job = await request.lease.write((tx) =>
      trashJob(tx, taskId, gone, this.d.clock.now().ms),
    );
    if (job === null || job === 'again') return job === 'again';
    await this.sendUpdate(job, request, true);
    return request.lease.write((tx) => trashed(tx, job));
  }

  /**
   * A 404 means "gone" only once the database has just been read: a database that is not shared
   * answers 404 for every page.
   */
  private async page(pageId: string, request: PushRequest) {
    const page = await this.d.notion.getPage(pageId);
    if (page === 'not_found') await this.checkColumns(request);
    return page;
  }

  /** A create that may have arrived is looked for, never just sent again. */
  private async find(entry: OutboxEntry, request: PushRequest): Promise<boolean> {
    const task = await request.lease.write((tx) => tx.get(entry.taskId));
    const title = sentTitle(entry, task ?? null);
    // Deleted, and the app was restarted: the page, if there is one, comes back with a read.
    if (title === undefined) this.d.logger.log('sync.create_unknown', { id: entry.taskId });
    const since = createdSince(entry, this.d.notion.skewMs());
    const rows: RemoteTask[] =
      title === undefined
        ? []
        : await this.d.notion.findCreated(request.dataSourceId, title, since);
    const when = { skewMs: this.d.notion.skewMs(), now: this.d.clock.now().ms };
    return request.lease.write((tx) => linkFound(tx, entry.taskId, rows, when));
  }

  private sendUpdate(job: Job, request: PushRequest, inTrash: boolean | undefined) {
    return this.request(job, request, () =>
      this.d.notion.updatePage(job.pageId ?? '', job.columns, inTrash),
    );
  }

  /** A failure is noted on the change before it is thrown on. */
  private async request<T>(job: Job, request: PushRequest, send: () => Promise<T>): Promise<T> {
    try {
      return await send();
    } catch (error) {
      // For a create the client has read the columns already.
      const failure = job.op === 'create' ? error : await this.explained(error, request);
      await request.lease.write((tx) => sendFailed(tx, job, failure, this.d.clock.now().ms));
      throw failure;
    }
  }

  /** A 400 may mean that a column is missing or has another type (LLD §5.3 D). */
  private async explained(error: unknown, request: PushRequest): Promise<unknown> {
    if (!(error instanceof NotionRequestError) || error.status !== 400) return error;
    try {
      await this.checkColumns(request);
    } catch (found) {
      return found;
    }
    return error;
  }

  private async checkColumns({ dataSourceId, lease }: PushRequest): Promise<void> {
    await lease.renew();
    const schema = await this.d.notion.getSchema(dataSourceId);
    const wrong = Object.values(COLUMNS).find(({ name, type }) => schema[name] !== type);
    if (wrong) throw new MissingColumnError(wrong.name);
  }

  private context({ dataSourceId }: PushRequest): JobContext {
    const { notion, ids, logger, clock } = this.d;
    const skewMs = notion.skewMs();
    return { dataSourceId, skewMs, ids, logger, now: clock.now().ms };
  }
}
