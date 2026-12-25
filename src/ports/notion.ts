/** The Notion database (LLD §5.1). Failures are the errors of `domain/errors`. */
import type { Day } from '../domain/dates';
import type { RemoteFields, RemoteTask } from '../domain/sync/mapping';

export interface DataSource {
  id: string;
  name: string;
}

export interface RemotePage {
  /** null when the page does not have the database's columns, as after a move elsewhere. */
  row: RemoteTask | null;
  inTrash: boolean;
  dataSourceId: string | null;
}

export interface NotionApi {
  findDataSources(): Promise<DataSource[]>;
  /** Column name -> type. */
  getSchema(ds: string): Promise<Record<string, string>>;
  /**
   * Open rows and rows done since `doneSince`. With `doneBefore`: only rows done from `doneSince`
   * up to, not including, that day.
   */
  queryRange(
    ds: string,
    doneSince: Day,
    doneBefore?: Day,
  ): Promise<{ rows: RemoteTask[]; complete: boolean }>;
  /** Rows with this title and Source "App", created since `sinceMs`. */
  findCreated(ds: string, title: string, sinceMs: number): Promise<RemoteTask[]>;
  getPage(id: string): Promise<RemotePage | 'not_found'>;
  createPage(ds: string, f: Partial<RemoteFields>): Promise<RemoteTask>;
  updatePage(id: string, f: Partial<RemoteFields>, inTrash?: boolean): Promise<RemoteTask>;
  /** Ends a wait Notion asked for, as before a disconnect; that request fails as busy. */
  cancelWaits(): void;
  /** Notion's clock minus the phone's, from the latest answer (LLD §5.3 A); 0 before one. */
  skewMs(): number;
}
