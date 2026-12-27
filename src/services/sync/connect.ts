/** Connect Notion, change the key or the database, disconnect (LLD §5.5). */
import { rangeStart } from '../../domain/backup/format';
import {
  MissingColumnError,
  NoAccessError,
  NotionBusyError,
  NotionOfflineError,
  OldColumnError,
  OldDatabaseBackError,
  OldDatabaseGoneError,
  OldDatabaseRefusedError,
  UnsentChangesError,
} from '../../domain/errors';
import { isConnected } from '../../domain/settings';
import { wrongColumn } from '../../domain/sync/mapping';
import { changeDatabaseText, connectText, syncText } from '../../domain/textSync';
import type { ClockPort } from '../../ports/clock';
import type { Logger } from '../../ports/logger';
import type { DataSource, NotionApi } from '../../ports/notion';
import type { KeyVault, TaskStore, TaskTx } from '../../ports/store';
import type { ActionDrain } from '../drain';
import { errorCode } from '../errorCode';
import { leaveOld, pagesOfOld } from './oldDatabase';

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
  if (error instanceof OldDatabaseRefusedError) return syncText.noAccess;
  if (error instanceof OldColumnError) return connectText.oldMissingColumn(error.column);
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
  const wrong = wrongColumn(schema);
  if (wrong) throw new MissingColumnError(wrong);
}

/** Another database is allowed only when nothing waits for the one before. */
async function requireSent(tx: TaskTx): Promise<void> {
  const changes = (await tx.outbox.all()).length;
  if (changes === 0) return;
  const dataSourceId = await tx.getSetting('dataSourceId');
  const sync = await tx.getSetting('sync');
  throw new UnsentChangesError(changes, !isConnected({ dataSourceId, sync }));
}

async function countDeletions(tx: TaskTx): Promise<number> {
  return (await tx.outbox.all()).filter((entry) => entry.op === 'trash').length;
}

/** What a change of database found: the old one's pages, or null when it is gone. */
interface Left {
  held: ReadonlySet<string> | null;
}

export class Connection {
  /** The key that was last checked. In memory only, also after a database is chosen. */
  private pending: { key: string; notion: NotionApi } | null = null;
  /** The client made last, also while its first request is on the way. */
  private client: NotionApi | null = null;
  private last: Promise<unknown> = Promise.resolve();

  constructor(private readonly d: ConnectionDeps) {}

  /** Saves nothing. An empty list: no database is shared with the key. */
  connect(key: string): Promise<DataSource[]> {
    return this.inTurn(async () => {
      this.pending = null;
      const trimmed = key.trim();
      if (trimmed === '') throw new NoAccessError('/v1/search');
      const notion = this.d.notionFor(trimmed);
      this.client = notion;
      const found = await notion.findDataSources();
      this.pending = { key: trimmed, notion };
      return found;
    });
  }

  /**
   * True when another database than the one before was saved. `keepAll` is the owner's yes to
   * `OldDatabaseGoneError`.
   */
  choose(ds: DataSource, { keepAll = false } = {}): Promise<boolean> {
    return this.inTurn(async () => {
      const chosen = this.pending;
      if (!chosen) throw new NoAccessError('/v1/data_sources');
      checkColumns(await chosen.notion.getSchema(ds.id));
      const before = await this.d.store.setting('dataSourceId');
      const old = before === ds.id ? null : before;
      const left = old === null ? null : await this.leave(old, chosen.notion, keepAll);
      this.d.notion.cancelWaits();
      const changingTo = left && ds.id;
      await this.withKey(chosen.key, changingTo, () => this.save(ds, left));
      this.d.logger.log(left ? 'notion.database_changed' : 'notion.connected');
      return left !== null;
    });
  }

  disconnect(): Promise<void> {
    // At once: a running sync must not sit out its wait first.
    this.d.notion.cancelWaits();
    this.client?.cancelWaits();
    return this.inTurn(async () => {
      this.pending = null;
      // Its requests carry the key.
      this.client = null;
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

  /**
   * A first connect cut off between saving the key and the database leaves a key that nothing
   * uses. In turn, so that a `choose` that is still saving keeps its key. Never rejects.
   */
  dropUnusedKey(): Promise<void> {
    return this.inTurn(async () => {
      if ((await connectedTo(this.d.store)) === null) await this.d.vault.clear();
    }).catch((failed: unknown) =>
      this.d.logger.log('notion.key_not_removed', { code: errorCode(failed) }),
    );
  }

  /** Reads the old database and says whether it may be left. Saves nothing. */
  private async leave(old: string, chosen: NotionApi, keepAll: boolean): Promise<Left> {
    const readers = { chosen, stored: this.d.notion, vault: this.d.vault };
    const held = await pagesOfOld(readers, old, rangeStart(this.d.clock.now().day));
    if (held === null && !keepAll) {
      throw new OldDatabaseGoneError(await this.d.store.mutate(countDeletions));
    }
    if (held !== null && keepAll) throw new OldDatabaseBackError();
    // A tap recorded outside the app is a change that waits, too, also one made during the read.
    await this.d.drain.drain();
    if (held !== null) await this.d.store.mutate(requireSent);
    return { held };
  }

  /**
   * The key goes first; if the rest is not saved, the key before comes back. Not when the database
   * did change although saving it reported a failure.
   */
  private async withKey(
    key: string,
    changingTo: string | null,
    save: () => Promise<void>,
  ): Promise<void> {
    const before = await this.d.vault.get();
    try {
      await this.d.vault.set(key);
      await save();
    } catch (error) {
      const now = await this.d.store.setting('dataSourceId').catch(() => null);
      if (changingTo === null || now !== changingTo) await this.putBack(before);
      throw error;
    }
  }

  private async putBack(key: string | null): Promise<void> {
    const back = key === null ? this.d.vault.clear() : this.d.vault.set(key);
    await back.catch((failed: unknown) =>
      this.d.logger.log('notion.key_not_restored', { code: errorCode(failed) }),
    );
  }

  /** `left`: what the change of database found. One transaction. */
  private save(ds: DataSource, left: Left | null): Promise<void> {
    return this.d.store.mutate(async (tx) => {
      const previous = await tx.getSetting('sync');
      if (left) {
        // Again: an edit may have come while the key was saved.
        if (left.held !== null) await requireSent(tx);
        await leaveOld(tx, left.held, rangeStart(this.d.clock.now().day));
        await tx.sync.setMark('asked_empty', null);
        await tx.sync.setMark('kept_empty', null);
        // A sync still running on the old database writes nothing more.
        await tx.sync.setMark('lease', null);
      }
      const asking = !left && previous.kind === 'ask_empty';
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
