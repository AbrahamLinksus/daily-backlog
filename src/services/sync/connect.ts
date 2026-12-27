/** Connect Notion, change the key or the database, disconnect (LLD §5.5). */
import { rangeStart } from '../../domain/backup/format';
import type { Day } from '../../domain/dates';
import {
  MissingColumnError,
  NoAccessError,
  NotionBusyError,
  NotionOfflineError,
  UnsentChangesError,
} from '../../domain/errors';
import { isConnected } from '../../domain/settings';
import { COLUMNS } from '../../domain/sync/mapping';
import { changeDatabaseText, connectText } from '../../domain/textSync';
import type { ClockPort } from '../../ports/clock';
import type { Logger } from '../../ports/logger';
import type { DataSource, NotionApi } from '../../ports/notion';
import type { KeyVault, TaskStore, TaskTx } from '../../ports/store';
import type { ActionDrain } from '../drain';
import { errorCode } from '../errorCode';
import { leftRange } from './missing';
import { NOTHING_AGREED } from './rows';

export interface ConnectionDeps {
  store: TaskStore;
  drain: Pick<ActionDrain, 'drain'>;
  notion: NotionApi;
  /** A client that uses this key, which is not saved yet. */
  notionFor: (key: string) => NotionApi;
  vault: KeyVault;
  clock: ClockPort;
  logger: Pick<Logger, 'log'>;
}

/** The database the app syncs with; null when it is not connected. */
export async function connectedTo(store: TaskStore): Promise<string | null> {
  const dataSourceId = await store.setting('dataSourceId');
  const sync = await store.setting('sync');
  return isConnected({ dataSourceId, sync }) ? dataSourceId : null;
}

/** What the Connect Notion sheet says when `connect` or `choose` fails. */
export function connectMessage(step: 'connect' | 'choose', error: unknown): string {
  if (error instanceof NoAccessError) {
    return step === 'connect' ? connectText.wrongKey : connectText.noAccess;
  }
  if (error instanceof MissingColumnError) return connectText.missingColumn(error.column);
  if (error instanceof UnsentChangesError) {
    const { unsent, unsentDisconnected } = changeDatabaseText;
    return (error.disconnected ? unsentDisconnected : unsent)(error.changes);
  }
  if (error instanceof NotionOfflineError) return connectText.offline;
  if (error instanceof NotionBusyError) return connectText.busy;
  return connectText.failed;
}

function checkColumns(schema: Record<string, string>): void {
  const wrong = Object.values(COLUMNS).find(({ name, type }) => schema[name] !== type);
  if (wrong) throw new MissingColumnError(wrong.name);
}

/** Another database is allowed only when nothing waits for the one before. */
async function requireSent(tx: TaskTx): Promise<void> {
  const changes = (await tx.outbox.all()).length;
  if (changes === 0) return;
  const dataSourceId = await tx.getSetting('dataSourceId');
  const sync = await tx.getSetting('sync');
  throw new UnsentChangesError(changes, !isConnected({ dataSourceId, sync }));
}

/**
 * The phone's copy of the old database goes: the tasks whose pages it just gave, and done tasks
 * past the range. Every other task is on the phone only, so it stays and is made anew in the new
 * database, with every column.
 */
async function replaceCopy(tx: TaskTx, held: ReadonlySet<string>, since: Day): Promise<void> {
  for (const task of await tx.all()) {
    const { id, notionPageId, changedAt } = task;
    const there = notionPageId !== null;
    if (there && (held.has(notionPageId) || leftRange(task, null, since))) {
      await tx.remove(id);
      continue;
    }
    await tx.put({ ...task, notionPageId: null });
    await tx.sync.setRecord(id, NOTHING_AGREED);
    await tx.enqueue(id, 'create', changedAt, true);
  }
}

export class Connection {
  /** The key that was last checked, in memory only until a database is chosen. */
  private pending: { key: string; notion: NotionApi } | null = null;
  private last: Promise<unknown> = Promise.resolve();

  constructor(private readonly d: ConnectionDeps) {}

  /** Saves nothing. An empty list: no database is shared with the key. */
  connect(key: string): Promise<DataSource[]> {
    return this.inTurn(async () => {
      this.pending = null;
      const trimmed = key.trim();
      if (trimmed === '') throw new NoAccessError('/v1/search');
      const notion = this.d.notionFor(trimmed);
      const found = await notion.findDataSources();
      this.pending = { key: trimmed, notion };
      return found;
    });
  }

  /** True when another database than the one before was saved. */
  choose(ds: DataSource): Promise<boolean> {
    return this.inTurn(async () => {
      const chosen = this.pending;
      if (!chosen) throw new NoAccessError('/v1/data_sources');
      checkColumns(await chosen.notion.getSchema(ds.id));
      const before = await this.d.store.setting('dataSourceId');
      const old = before === ds.id ? null : before;
      const held = old === null ? null : await this.pagesOf(old, chosen.notion);
      this.d.notion.cancelWaits();
      await this.withKey(chosen.key, () => this.save(ds, held));
      this.d.logger.log(held ? 'notion.database_changed' : 'notion.connected');
      return held !== null;
    });
  }

  disconnect(): Promise<void> {
    // At once: a running sync must not sit out its wait first.
    this.d.notion.cancelWaits();
    return this.inTurn(async () => {
      this.pending = null;
      await this.d.vault.clear();
      // The database stays noted, so that it can be told from another one later. Without its
      // lease a running sync writes nothing more.
      await this.d.store.mutate(async (tx) => {
        await tx.setSetting('sync', { kind: 'not_connected' });
        await tx.sync.setMark('lease', null);
      });
      this.d.logger.log('notion.disconnected');
    });
  }

  /** The pages the old database still has, asked with the new key and then with the stored one. */
  private async pagesOf(old: string, chosen: NotionApi): Promise<Set<string>> {
    // A tap recorded outside the app is a change that waits, too.
    await this.d.drain.drain();
    await this.d.store.mutate(requireSent);
    const since = rangeStart(this.d.clock.now().day);
    for (const notion of [chosen, this.d.notion]) {
      try {
        const { rows } = await notion.queryRange(old, since);
        return new Set(rows.map((row) => row.pageId));
      } catch (error) {
        const unreadable = error instanceof NoAccessError || error instanceof MissingColumnError;
        if (!unreadable) throw error;
      }
    }
    return new Set();
  }

  /** The key goes first; if the rest is not saved, the key before comes back. */
  private async withKey(key: string, save: () => Promise<void>): Promise<void> {
    const before = await this.d.vault.get();
    try {
      await this.d.vault.set(key);
      await save();
    } catch (error) {
      const back = before === null ? this.d.vault.clear() : this.d.vault.set(before);
      await back.catch((failed: unknown) =>
        this.d.logger.log('notion.key_not_restored', { code: errorCode(failed) }),
      );
      throw error;
    }
  }

  /** `held`: the old database's pages, when the database changes. One transaction. */
  private save(ds: DataSource, held: ReadonlySet<string> | null): Promise<void> {
    return this.d.store.mutate(async (tx) => {
      const previous = await tx.getSetting('sync');
      if (held) {
        // Again: an edit may have come while the old database was read.
        await requireSent(tx);
        await replaceCopy(tx, held, rangeStart(this.d.clock.now().day));
        await tx.sync.setMark('asked_empty', null);
        await tx.sync.setMark('kept_empty', null);
        // A sync still running on the old database writes nothing more.
        await tx.sync.setMark('lease', null);
      }
      const asking = !held && previous.kind === 'ask_empty';
      await tx.setSetting('dataSourceId', ds.id);
      await tx.setSetting('databaseName', ds.name);
      await tx.setSetting('sync', asking ? previous : { kind: 'read_failed' });
    });
  }

  private inTurn<T>(job: () => Promise<T>): Promise<T> {
    const result = this.last.then(job);
    this.last = result.catch(() => undefined);
    return result;
  }
}
