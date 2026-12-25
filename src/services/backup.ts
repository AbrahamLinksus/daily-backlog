/** The daily backup file (LLD §10.2). It says how it went in the `lastBackup` setting. */
import {
  backupDay,
  backupName,
  buildBackup,
  parseBackup,
  serializeBackup,
} from '../domain/backup/format';
import type { Day, Now } from '../domain/dates';
import { BackupNotSavedError } from '../domain/errors';
import type { ClockPort } from '../ports/clock';
import type { FolderAccess } from '../ports/files';
import type { Logger } from '../ports/logger';
import type { TaskStore } from '../ports/store';
import { errorCode } from './errorCode';
import { readSettings } from './readSettings';

const KEPT = 7;

interface BackupDeps {
  store: TaskStore;
  folder: FolderAccess;
  clock: ClockPort;
  logger: Pick<Logger, 'log'>;
}

export class Backup {
  private last: Promise<void> = Promise.resolve();

  constructor(private readonly d: BackupDeps) {}

  /** A new folder has no result yet. Closing the picker changes nothing. */
  async chooseFolder(): Promise<void> {
    const uri = await this.d.folder.pick();
    if (uri === null) return;
    await this.d.store.mutate(async (tx) => {
      await tx.setSetting('backupFolderUri', uri);
      await tx.setSetting('lastBackup', null);
    });
  }

  /**
   * Writes today's file unless it is there and whole. One run at a time, and never rejects: a
   * failure is recorded and the next run tries again.
   */
  runDaily(): Promise<void> {
    this.last = this.last.then(() => this.attempt());
    return this.last;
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
      const saved = await this.hasWhole(folder, now.day);
      if (saved && (await this.recordedOk(now.day))) return;
      if (!saved) await this.write(folder, now);
      // Reached only with today's file read back whole.
      await this.prune(folder, now.day);
    } catch (error) {
      await this.record(now.day, false);
      throw error;
    }
    await this.record(now.day, true);
  }

  private async hasWhole(folder: string, day: Day): Promise<boolean> {
    const name = backupName(day);
    if (!(await this.d.folder.names(folder)).includes(name)) return false;
    return parseBackup(await this.d.folder.read(folder, name))?.day === day;
  }

  private async write(folder: string, now: Now): Promise<void> {
    const settings = await readSettings(this.d.store);
    const text = serializeBackup(buildBackup(await this.d.store.all(), settings, now));
    // Checked before writing, so a file that could not be restored is never made.
    if (!parseBackup(text)) throw new BackupNotSavedError();
    const name = backupName(now.day);
    await this.d.folder.write(folder, name, text);
    if ((await this.d.folder.read(folder, name)) !== text) throw new BackupNotSavedError();
  }

  /**
   * Removes the daily files older than the 7th newest whole one. A half or unreadable file does
   * not count, so it never pushes a good one out. Files dated after today are left alone.
   */
  private async prune(folder: string, today: Day): Promise<void> {
    const dated = (await this.d.folder.names(folder))
      .flatMap((name) => {
        const day = backupDay(name);
        return day !== null && day <= today ? [{ name, day }] : [];
      })
      .sort((a, b) => b.day.localeCompare(a.day));
    let whole = 0;
    for (const { name } of dated) {
      if (whole >= KEPT) await this.d.folder.remove(folder, name);
      else if (await this.readsWhole(folder, name)) whole += 1;
    }
  }

  private async readsWhole(folder: string, name: string): Promise<boolean> {
    try {
      return parseBackup(await this.d.folder.read(folder, name)) !== null;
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
