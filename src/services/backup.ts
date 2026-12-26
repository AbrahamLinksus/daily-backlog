/** The daily backup file (LLD §10.2), which says how it went in `lastBackup`, and restoring one. */
import {
  backupDay,
  backupName,
  buildBackup,
  isOtherFormat,
  parseBackup,
  serializeBackup,
  type BackupFile,
} from '../domain/backup/format';
import type { RestorePlan } from '../domain/backup/restorePlan';
import type { Day, Now } from '../domain/dates';
import { BackupNotSavedError } from '../domain/errors';
import type { FolderFile } from '../ports/files';
import { errorCode } from './errorCode';
import { readSettings } from './readSettings';
import { Restore, type OpenedBackup, type RestoreDeps, type Restored } from './restore';

const KEPT = 7;

export class Backup {
  /** The daily runs, folder choices and restores, one at a time. */
  private last: Promise<unknown> = Promise.resolve();
  private readonly restoring: Restore;

  constructor(private readonly d: RestoreDeps) {
    this.restoring = new Restore(d, (job) => this.inTurn(job));
  }

  /**
   * The address of the file the owner picks for `open`; null if they close the picker. Throws
   * `FilePickerError`.
   */
  async chooseFile(): Promise<string | null> {
    try {
      return await this.d.picked.pick();
    } catch (error) {
      this.d.logger.log('restore.pick_failed', { code: errorCode(error) });
      throw error;
    }
  }

  /** Throws `NotABackupError`. Changes nothing. */
  open(uri: string): Promise<OpenedBackup> {
    return this.restoring.open(uri);
  }

  /** Changes nothing but what the sync before it brings. */
  plan(file: BackupFile): Promise<RestorePlan> {
    return this.restoring.plan(file);
  }

  /** `changed` when the removal list is no longer `shown`: nothing was restored. */
  restore(file: BackupFile, shown: RestorePlan): Promise<Restored> {
    return this.restoring.restore(file, shown);
  }

  /**
   * A new folder has no result yet. Closing the picker changes nothing, and neither does a folder
   * that is refused (`FolderNotSupportedError`). Saved after any run under way, which would
   * otherwise record its result against the new folder.
   */
  async chooseFolder(): Promise<void> {
    const uri = await this.d.folder.pick();
    if (uri === null) return;
    await this.inTurn(() =>
      this.d.store.mutate(async (tx) => {
        await tx.setSetting('backupFolderUri', uri);
        await tx.setSetting('lastBackup', null);
      }),
    );
  }

  /**
   * Writes today's file unless it is there and whole. One run at a time, and never rejects: a
   * failure is recorded and the next run tries again.
   */
  runDaily(): Promise<void> {
    return this.inTurn(() => this.attempt());
  }

  /** A job that fails does not stop the ones after it. */
  private inTurn<T>(job: () => Promise<T>): Promise<T> {
    const done = this.last.then(job);
    this.last = done.catch(() => {});
    return done;
  }

  private async attempt(): Promise<void> {
    try {
      const folder = await this.d.store.setting('backupFolderUri');
      if (folder !== null) await this.saveToday(folder);
    } catch (error) {
      this.d.logger.log('backup.failed', { code: errorCode(error) });
    }
  }

  private async saveToday(folder: string): Promise<void> {
    const now = this.d.clock.now();
    try {
      // Listed once a run: each listing asks Android about every file.
      const files = await this.d.folder.files(folder);
      const name = backupName(now.day);
      const existing = files.find((file) => file.name === name);
      const saved = existing !== undefined && (await this.isToday(existing, now.day));
      if (saved && (await this.recordedOk(now.day))) return;
      const today = existing ?? (await this.d.folder.create(folder, name));
      if (!saved) await this.write(today, now);
      // Reached only with today's file read back whole.
      await this.prune([...files.filter((file) => file.name !== name), today], now.day);
    } catch (error) {
      await this.record(now.day, false);
      throw error;
    }
    await this.record(now.day, true);
  }

  /** False for a half file, which is written again. A later version's file is never touched. */
  private async isToday(file: FolderFile, day: Day): Promise<boolean> {
    const text = await file.read();
    if (isOtherFormat(text)) throw new BackupNotSavedError();
    return parseBackup(text)?.day === day;
  }

  private async write(file: FolderFile, now: Now): Promise<void> {
    const settings = await readSettings(this.d.store);
    const text = serializeBackup(buildBackup(await this.d.store.all(), settings, now));
    // Checked before writing, so a file that could not be restored is never written.
    if (!parseBackup(text)) throw new BackupNotSavedError();
    await file.write(text);
    if ((await file.read()) !== text) throw new BackupNotSavedError();
  }

  /**
   * Removes the daily files older than the 7th newest whole one. A half or unreadable file does
   * not count, so it never pushes a good one out. Files dated after today are left alone.
   */
  private async prune(files: FolderFile[], today: Day): Promise<void> {
    const dated = files
      .flatMap((file) => {
        const day = backupDay(file.name);
        return day !== null && day <= today ? [{ file, day }] : [];
      })
      .sort((a, b) => b.day.localeCompare(a.day));
    let whole = 0;
    for (const { file } of dated) {
      if (whole >= KEPT) await file.remove();
      else if (await this.readsWhole(file)) whole += 1;
    }
  }

  private async readsWhole(file: FolderFile): Promise<boolean> {
    try {
      return parseBackup(await file.read()) !== null;
    } catch {
      return false;
    }
  }

  private async recordedOk(day: Day): Promise<boolean> {
    const last = await this.d.store.setting('lastBackup');
    return last?.day === day && last.ok;
  }

  private record(day: Day, ok: boolean): Promise<void> {
    return this.d.store.mutate((tx) => tx.setSetting('lastBackup', { day, ok }));
  }
}
