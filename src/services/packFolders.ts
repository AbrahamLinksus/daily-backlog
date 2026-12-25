/**
 * Looks after the pack folders, and tells everyone of a change. A file goes only when no row uses
 * it, the phone has taken the rows as they are now, and no work on its pack is still running.
 */
import { filesOf, type Pack } from '../domain/packs';
import type { PackFiles } from '../ports/files';
import type { Logger } from '../ports/logger';
import type { PackStore } from '../ports/packs';
import type { TaskStore } from '../ports/store';
import { errorCode } from './errorCode';
import type { PackReader } from './packReader';
import type { Publisher } from './publisher';

export interface PackFoldersDeps {
  reader: PackReader;
  packs: PackStore;
  files: PackFiles;
  store: TaskStore;
  publisher: Pick<Publisher, 'publishChecked'>;
  logger: Pick<Logger, 'log'>;
}

export class PackFolders {
  /** Work running in each pack's folder that has files no row names yet, or reads them. */
  private readonly held = new Map<string, number>();
  /** Saves to a file, running or waiting, that will still read the pack's folder. */
  private readonly saving = new Map<string, number>();
  /** Folders to delete once their last save has ended. */
  private readonly doomed = new Set<string>();
  /** Packs that may hold a file no row uses. */
  private readonly stale = new Set<string>();
  /** Row changes so far: a publish started before one does not carry it. */
  private changes = 0;

  constructor(private readonly d: PackFoldersDeps) {}

  /** While `work` runs, no clean-up touches the folder. */
  async hold<T>(packId: string, work: () => Promise<T>): Promise<T> {
    this.held.set(packId, (this.held.get(packId) ?? 0) + 1);
    try {
      return await work();
    } finally {
      const others = (this.held.get(packId) ?? 1) - 1;
      if (others > 0) this.held.set(packId, others);
      else this.held.delete(packId);
    }
  }

  /**
   * `hold` for a save to a file. A delete of the folder waits for it, as the phone may read the
   * files only when earlier saves have ended. If the app goes first, the next start deletes it.
   */
  async holdForSave<T>(packId: string, save: () => Promise<T>): Promise<T> {
    this.saving.set(packId, (this.saving.get(packId) ?? 0) + 1);
    try {
      return await this.hold(packId, save);
    } finally {
      const others = (this.saving.get(packId) ?? 1) - 1;
      if (others > 0) this.saving.set(packId, others);
      else {
        this.saving.delete(packId);
        if (this.doomed.delete(packId)) this.removeFolder(packId);
      }
    }
  }

  /** Called inside the transaction that changes the pack's rows. */
  changed(packId: string): void {
    this.changes += 1;
    this.stale.add(packId);
  }

  /**
   * After a saved change: the empty store change tells the screens, the publish tells the widget
   * and notifications, and then the old files go. Never rejects: the change is saved already.
   */
  async announce(): Promise<void> {
    await this.d.reader.tryLoad();
    try {
      await this.d.store.mutate(async () => undefined);
    } catch (error) {
      this.d.logger.log('pack.announce_failed', { code: errorCode(error) });
    }
    const carried = this.changes;
    if (!(await this.d.publisher.publishChecked())) return;
    for (const id of [...this.stale]) await this.tidy(id, carried);
  }

  /** At a start: what an earlier run could not remove. */
  async tidyAll(): Promise<void> {
    const unused = (await this.d.packs.all()).filter((pack) => this.unused(pack).length > 0);
    if (unused.length === 0) return;
    unused.forEach((pack) => this.stale.add(pack.id));
    await this.announce();
  }

  /**
   * Removes the files that a failed change has just stored, unless a row uses them. With other
   * work on the pack running, which may have stored the same sound, they are left for later.
   * Called from inside `hold`.
   */
  async discard(packId: string, paths: string[]): Promise<void> {
    await this.inView(packId, (pack) => {
      if (!pack) return this.removeFolder(packId);
      this.stale.add(packId);
      if ((this.held.get(packId) ?? 0) > 1) return;
      const used = new Set(filesOf(pack));
      paths.filter((path) => !used.has(path)).forEach((path) => this.removeFile(path));
    });
  }

  /**
   * The folder of an import that failed, unless its row was saved after all: a save can fail
   * after its commit. Read outside a transaction, so that a busy store does not keep the files.
   * The id is new, so nothing else is working in the folder.
   */
  async discardImport(packId: string): Promise<void> {
    try {
      const rows = await this.d.packs.all();
      if (!rows.some((pack) => pack.id === packId)) this.removeFolder(packId);
    } catch (error) {
      this.d.logger.log('pack.cleanup_failed', { code: errorCode(error) });
    }
  }

  /**
   * Folders without a row, left by a cut-off import or a delete. Inside a transaction, so that no
   * row can be added between reading them and deleting. `keep` are folders that have no row.
   */
  removeLeftovers(keep: string[]): Promise<void> {
    return this.d.packs.mutate(async (tx) => {
      const used = new Set([...keep, ...(await tx.packs()).map((pack) => pack.id)]);
      for (const id of this.d.files.folders()) {
        if (!used.has(id) && !this.held.has(id)) this.removeFolder(id);
      }
    });
  }

  /**
   * For a folder without a row. One that a save still reads goes when the save ends. One that
   * cannot be deleted is tried again at the next start.
   */
  removeFolder(packId: string): void {
    if (this.saving.has(packId)) {
      this.doomed.add(packId);
      return;
    }
    try {
      this.d.files.removeFolder(packId);
    } catch (error) {
      this.d.logger.log('pack.cleanup_failed', { code: errorCode(error) });
    }
  }

  private tidy(packId: string, carried: number): Promise<void> {
    return this.inView(packId, (pack) => {
      // A later change publishes and tidies for itself; held files are tidied after a later one.
      if (!pack || carried !== this.changes || this.held.has(packId)) return;
      this.unused(pack).forEach((path) => this.removeFile(path));
      this.stale.delete(packId);
    });
  }

  /**
   * `act` sees the pack's row inside a transaction and must not wait, so that nothing can start
   * in between. A failure is logged: the files stay, which harms nothing.
   */
  private async inView(packId: string, act: (pack: Pack | undefined) => void): Promise<void> {
    try {
      await this.d.packs.mutate(async (tx) => {
        act((await tx.packs()).find((pack) => pack.id === packId));
      });
    } catch (error) {
      this.d.logger.log('pack.cleanup_failed', { code: errorCode(error) });
    }
  }

  private unused(pack: Pack): string[] {
    const used = new Set(filesOf(pack));
    try {
      return this.d.files.stored(pack.id).filter((path) => !used.has(path));
    } catch (error) {
      this.d.logger.log('pack.cleanup_failed', { code: errorCode(error) });
      return [];
    }
  }

  private removeFile(path: string): void {
    try {
      this.d.files.remove(path);
    } catch (error) {
      this.d.logger.log('pack.cleanup_failed', { code: errorCode(error) });
    }
  }
}
