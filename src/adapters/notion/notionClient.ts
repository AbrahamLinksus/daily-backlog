/** `NotionApi` over Notion's web API (LLD §5.2). */
import type { Day } from '../../domain/dates';
import {
  MissingColumnError,
  NoAccessError,
  NotionDataError,
  NotionRequestError,
} from '../../domain/errors';
import { COLUMNS, type RemoteFields, type RemoteTask } from '../../domain/sync/mapping';
import type { DataSource, NotionApi, RemotePage } from '../../ports/notion';
import { dataSourceOf, listOf, pageOf, schemaOf, taskOf } from './parse';
import { ALL_COLUMNS_QUERY, createdFilter, propertiesOf, rangeFilter } from './requestBodies';
import { NotionTransport, type NotionRequest, type TransportDeps } from './transport';

const PAGE_SIZE = 100;
const ROW_LIMIT = 10_000;
/** An edit between two pages of results does not move a row under this order. */
const OLDEST_FIRST = [{ timestamp: 'created_time', direction: 'ascending' }];

interface Listing {
  items: unknown[];
  complete: boolean;
}

const sourcePath = (ds: string): string => `/v1/data_sources/${encodeURIComponent(ds)}`;
const pagePath = (id: string): string => `/v1/pages/${encodeURIComponent(id)}`;

const is = (error: unknown, status: number): boolean =>
  error instanceof NotionRequestError && error.status === status;

/** A row that came twice is kept once, as it came last. */
function onePerPage(items: unknown[]): RemoteTask[] {
  return [...new Map(items.map(taskOf).map((row) => [row.pageId, row])).values()];
}

export class NotionClient implements NotionApi {
  private readonly http: NotionTransport;

  constructor(deps: TransportDeps) {
    this.http = new NotionTransport(deps);
  }

  skewMs(): number {
    return this.http.skewMs();
  }

  cancelWaits(): void {
    this.http.cancelWaits();
  }

  async findDataSources(): Promise<DataSource[]> {
    const filter = { property: 'object', value: 'data_source' };
    const found = await this.list({ method: 'POST', path: '/v1/search' }, { filter });
    if (!found.complete) throw new NotionDataError('/v1/search');
    return found.items.map(dataSourceOf);
  }

  async getSchema(ds: string): Promise<Record<string, string>> {
    return schemaOf(await this.onSource({ method: 'GET', path: sourcePath(ds) }));
  }

  async queryRange(
    ds: string,
    doneSince: Day,
    doneBefore?: Day,
  ): Promise<{ rows: RemoteTask[]; complete: boolean }> {
    const { items, complete } = await this.query(ds, rangeFilter(doneSince, doneBefore));
    return { rows: onePerPage(items), complete };
  }

  async findCreated(ds: string, title: string, sinceMs: number): Promise<RemoteTask[]> {
    const { items, complete } = await this.query(ds, createdFilter(title, sinceMs));
    // "Nothing found" from half a search would create the task a second time.
    if (!complete) throw new NotionDataError(`${sourcePath(ds)}/query`);
    return onePerPage(items);
  }

  async getPage(id: string): Promise<RemotePage | 'not_found'> {
    try {
      return pageOf(await this.http.send({ method: 'GET', path: pagePath(id) }));
    } catch (error) {
      if (is(error, 404)) return 'not_found';
      throw error;
    }
  }

  async createPage(ds: string, f: Partial<RemoteFields>): Promise<RemoteTask> {
    const parent = { type: 'data_source_id', data_source_id: ds };
    const body = { parent, properties: propertiesOf(f) };
    const request: NotionRequest = { method: 'POST', path: '/v1/pages', body, create: true };
    return taskOf(await this.named(ds, () => this.onSource(request)));
  }

  async updatePage(id: string, f: Partial<RemoteFields>, inTrash?: boolean): Promise<RemoteTask> {
    const trash = inTrash === undefined ? {} : { in_trash: inTrash };
    const body = { properties: propertiesOf(f), ...trash };
    return taskOf(await this.http.send({ method: 'PATCH', path: pagePath(id), body }));
  }

  /** A 404 here means the key cannot see the database. */
  private async onSource(request: NotionRequest): Promise<unknown> {
    try {
      return await this.http.send(request);
    } catch (error) {
      if (!(error instanceof NotionRequestError) || error.status !== 404) throw error;
      throw new NoAccessError(error.path, error.status, error.code);
    }
  }

  private query(ds: string, filter: unknown): Promise<Listing> {
    const path = `${sourcePath(ds)}/query`;
    const request: NotionRequest = { method: 'PATCH', path, query: ALL_COLUMNS_QUERY };
    return this.named(ds, () => this.list(request, { filter, sorts: OLDEST_FIRST }));
  }

  /** On a 400, names the column that is missing or has another type, if one is. */
  private async named<T>(ds: string, work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (is(error, 400)) await this.checkColumns(ds);
      throw error;
    }
  }

  private async checkColumns(ds: string): Promise<void> {
    const schema = await this.getSchema(ds);
    const wrong = Object.values(COLUMNS).find(({ name, type }) => schema[name] !== type);
    if (wrong) throw new MissingColumnError(wrong.name);
  }

  /** Every page of a list; a refused cursor or too many rows leaves it incomplete. */
  private async list(request: NotionRequest, body: object): Promise<Listing> {
    const items: unknown[] = [];
    const seen = new Set<string>();
    let cursor: string | null = null;
    do {
      const from: object = cursor === null ? {} : { start_cursor: cursor };
      const sent = { ...request, body: { ...body, page_size: PAGE_SIZE, ...from } };
      const answer = await this.onSource(sent).catch((error: unknown) => {
        if (cursor !== null && is(error, 400)) return undefined;
        throw error;
      });
      if (answer === undefined) return { items, complete: false };
      const page = listOf(answer);
      items.push(...page.results);
      cursor = page.next;
      const stuck = cursor !== null && (seen.has(cursor) || items.length >= ROW_LIMIT);
      if (!page.complete || stuck) return { items, complete: false };
      if (cursor !== null) seen.add(cursor);
    } while (cursor !== null);
    return { items, complete: true };
  }
}
