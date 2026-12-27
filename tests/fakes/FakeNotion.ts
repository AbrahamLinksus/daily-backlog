/** `NotionApi` in memory, with every failure of LLD §16. No network. */
import type { Day } from '../../src/domain/dates';
import {
  MissingColumnError,
  NoAccessError,
  NotionBusyError,
  NotionDataError,
  NotionOfflineError,
  NotionRequestError,
  NotionUnavailableError,
  type NotionError,
} from '../../src/domain/errors';
import { COLUMNS, type RemoteFields, type RemoteTask } from '../../src/domain/sync/mapping';
import type { DataSource, NotionApi, RemotePage } from '../../src/ports/notion';

export const FAKE_SOURCE = '00000000-0000-4000-8000-00000000d501';

export type Failure =
  'wrong_key' | 'no_access' | 'offline' | 'timeout' | 'server_error' | 'bad_request' | 'bad_answer';

const FAILURES: Record<Failure, () => NotionError> = {
  wrong_key: () => new NoAccessError('/fake', 401, 'unauthorized'),
  no_access: () => new NoAccessError('/fake', 404, 'object_not_found'),
  offline: () => new NotionOfflineError('/fake'),
  timeout: () => new NotionUnavailableError('/fake', null, 'timeout'),
  server_error: () => new NotionUnavailableError('/fake', 503, 'service_unavailable'),
  bad_request: () => new NotionRequestError('/fake', 400, 'validation_error'),
  bad_answer: () => new NotionDataError('/fake'),
};

interface Row {
  task: RemoteTask;
  inTrash: boolean;
  dataSourceId: string;
}

const EMPTY: RemoteFields = {
  title: '',
  day: null,
  deadline: null,
  done: false,
  doneOn: null,
  notes: '',
  source: '',
  plainLabels: false,
  doneLabel: '',
  snoozeLabel: '',
  tomorrowLabel: '',
  pickLabel: '',
};

export class FakeNotion implements NotionApi {
  /** Notion's clock. */
  nowMs = Date.parse('2026-12-24T12:00:30.000Z');
  skew = 0;
  cutToMinute = true;
  /** Queries return no rows. */
  empty = false;
  /** The database is not shared with the key: its pages answer 404, the database gives no access. */
  unshared = false;
  /** Queries say they could not read everything. */
  incomplete = false;
  readonly rows = new Map<string, Row>();
  /** The databases the key can see. */
  readonly sources = new Set<string>([FAKE_SOURCE]);
  /** Pages that answer 404. */
  readonly hidden = new Set<string>();
  readonly calls: string[] = [];
  readonly columns: Record<string, string> = Object.fromEntries(
    Object.values(COLUMNS).map(({ name, type }) => [name, type]),
  );
  private readonly failures: (Error | null)[] = [];
  private lostCreates = 0;
  private made = 0;

  /** The next calls fail, one for each entry. */
  fail(...failures: Failure[]): void {
    this.failures.push(...failures.map((failure) => FAILURES[failure]()));
  }

  /** 429 with `Retry-After`. */
  busy(retryAfterSeconds: number): void {
    const until = this.nowMs + retryAfterSeconds * 1000;
    this.failures.push(new NotionBusyError('/fake', until, 429, 'rate_limited'));
  }

  /** The next create is saved and then answers 503. */
  loseNextCreate(): void {
    this.lostCreates += 1;
  }

  renameColumn(from: string, to: string): void {
    this.columns[to] = this.columns[from] ?? 'rich_text';
    delete this.columns[from];
  }

  /** Adds a row as if typed in Notion. */
  seed(fields: Partial<RemoteFields>, dataSourceId = FAKE_SOURCE): RemoteTask {
    this.made += 1;
    const task = {
      pageId: `00000000-0000-4000-8000-${String(this.made).padStart(12, '0')}`,
      createdMs: this.stamp(),
      editedMs: this.stamp(),
      fields: { ...EMPTY, ...fields },
    };
    this.rows.set(task.pageId, { task, inTrash: false, dataSourceId });
    return task;
  }

  cancelWaits(): void {
    this.calls.push('cancelWaits');
  }

  skewMs(): number {
    return this.skew;
  }

  async findDataSources(): Promise<DataSource[]> {
    this.begin('findDataSources');
    return this.empty ? [] : [...this.sources].map((id) => ({ id, name: 'Backlog' }));
  }

  async getSchema(ds: string): Promise<Record<string, string>> {
    this.begin('getSchema');
    this.checkSource(ds);
    return { ...this.columns };
  }

  async queryRange(ds: string, doneSince: Day, doneBefore?: Day) {
    this.begin('queryRange');
    const rows = this.liveRows(ds).filter((task) => {
      const { done, doneOn } = task.fields;
      if (doneBefore !== undefined) {
        return done && doneOn !== null && doneOn >= doneSince && doneOn < doneBefore;
      }
      if (!done) return true;
      if (doneOn !== null) return doneOn >= doneSince;
      return task.editedMs >= Date.parse(`${doneSince}T00:00:00Z`);
    });
    return { rows: this.empty ? [] : rows, complete: !this.incomplete };
  }

  async findCreated(ds: string, title: string, sinceMs: number): Promise<RemoteTask[]> {
    this.begin('findCreated');
    if (this.incomplete) throw FAILURES.bad_answer();
    const since = sinceMs - (sinceMs % 60_000);
    return this.liveRows(ds).filter(
      ({ fields, createdMs }) =>
        fields.title === title && fields.source === 'App' && createdMs >= since,
    );
  }

  async getPage(id: string): Promise<RemotePage | 'not_found'> {
    this.begin('getPage');
    const row = this.rows.get(id);
    if (!row || this.hidden.has(id) || this.unshared) return 'not_found';
    const readable = this.sources.has(row.dataSourceId) && this.wrongColumn() === undefined;
    return {
      row: readable ? { ...row.task } : null,
      inTrash: row.inTrash,
      dataSourceId: row.dataSourceId,
    };
  }

  async createPage(ds: string, f: Partial<RemoteFields>): Promise<RemoteTask> {
    this.begin('createPage');
    this.checkSource(ds);
    // As the real client: a create that names a missing column is refused. One that lacks only
    // columns it did not send is saved, and the answer then cannot be read. VERIFY (T-55).
    const wrong = this.wrongColumns();
    const refused = wrong.find((column) => column.key in f);
    if (refused) throw new MissingColumnError(refused.name);
    const task = this.seed(f, ds);
    if (wrong[0]) throw new MissingColumnError(wrong[0].name);
    if (this.lostCreates > 0) {
      this.lostCreates -= 1;
      throw new NotionUnavailableError('/fake', 503, 'service_unavailable');
    }
    return { ...task };
  }

  async updatePage(id: string, f: Partial<RemoteFields>, inTrash?: boolean): Promise<RemoteTask> {
    this.begin('updatePage');
    const wrong = this.wrongColumns();
    if (wrong.some((column) => column.key in f)) throw FAILURES.bad_request();
    const row = this.rows.get(id);
    if (!row || this.hidden.has(id) || this.unshared) {
      throw new NotionRequestError('/fake', 404, 'object_not_found');
    }
    row.task = { ...row.task, editedMs: this.stamp(), fields: { ...row.task.fields, ...f } };
    row.inTrash = inTrash ?? row.inTrash;
    if (wrong[0]) throw new MissingColumnError(wrong[0].name);
    return { ...row.task };
  }

  private stamp(): number {
    return this.cutToMinute ? this.nowMs - (this.nowMs % 60_000) : this.nowMs;
  }

  private begin(call: string): void {
    this.calls.push(call);
    const failure = this.failures.shift();
    if (failure) throw failure;
  }

  private liveRows(ds: string): RemoteTask[] {
    this.checkSource(ds);
    this.checkColumns();
    return [...this.rows.values()]
      .filter((row) => !row.inTrash && row.dataSourceId === ds && !this.hidden.has(row.task.pageId))
      .map((row) => ({ ...row.task }));
  }

  private checkSource(ds: string): void {
    if (!this.sources.has(ds) || this.unshared) throw FAILURES.no_access();
  }

  private wrongColumn() {
    return this.wrongColumns()[0];
  }

  private wrongColumns() {
    return Object.entries(COLUMNS)
      .map(([key, spec]) => ({ key, ...spec }))
      .filter(({ name, type }) => this.columns[name] !== type);
  }

  private checkColumns(): void {
    const wrong = this.wrongColumn();
    if (wrong) throw new MissingColumnError(wrong.name);
  }
}
