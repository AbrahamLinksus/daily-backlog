/** The daily backup file (LLD §10.2). It says how it went in the `lastBackup` setting. */
import {
  backupDay,
  backupName,
  buildBackup,
  isOtherFormat,
  parseBackup,
  serializeBackup,
} from '../domain/backup/format';
import type { Day, Now } from '../domain/dates';
import { BackupNotSavedError } from '../domain/errors';
import type { ClockPort } from '../ports/clock';
import type { FolderAccess, FolderFile, FolderListing } from '../ports/files';
import type { Logger } from '../ports/logger';
import type { TaskStore } from '../ports/store';
import { errorCode } from './errorCode';
import { readSettings } from './readSettings';

const KEPT = 7;

/** The daily files up to today, newest first. Others, and those dated later, are left alone. */
const datedFiles = (files: FolderFile[], today: Day) =>
  files
    .flatMap((file) => {
      const day = backupDay(file.name);
      return day !== null && day <= today ? [{ file, day }] : [];
    })
    .sort((a, b) => b.day.localeCompare(a.day));

/** True if the listing is complete and shows days old enough to go. */
const isUntidy = ({ files, complete }: FolderListing, today: Day): boolean =>
  complete && new Set(datedFiles(files, today).map(({ day }) => day)).size > KEPT;

interface BackupDeps {
  store: TaskStore;
  folder: FolderAccess;
  clock: ClockPort;
  logger: Pick<Logger, 'log'>;
}

export class Backup {
  private last: Promise<void> = Promise.resolve();

  constructor(private readonly d: BackupDeps) {}

  /**
   * A new folder has no result yet. Closing the picker changes nothing, and neither does a folder
   * that is refused (`FolderNotSupportedError`). Saved after any run under way, which would
   * otherwise record its result against the new folder.
   */
  async chooseFolder(): Promise<void> {
    const uri = await this.d.folder.pick();
    if (uri === null) return;
    const saved = this.last.then(() =>
      this.d.store.mutate(async (tx) => {
        await tx.setSetting('backupFolderUri', uri);
        await tx.setSetting('lastBackup', null);
      }),
    );
    this.last = saved.catch(() => {});
    await saved;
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
      if (!(await this.bringUpToDate(folder, now))) return;
    } catch (error) {
      await this.record(now.day, false);
      throw error;
    }
    await this.record(now.day, true);
  }

  /** False if an earlier run of today left nothing to do. */
  private async bringUpToDate(folder: string, now: Now): Promise<boolean> {
    // Listed once a run: each listing asks Android about every file.
    const listing = await this.d.folder.files(folder);
    const { files, complete } = listing;
    const name = backupName(now.day);
    const existing = files.find((file) => file.name === name);
    // Saved earlier today, and not listed yet: another file of that name would be made.
    if (!complete && !existing && (await this.recordedOk(now.day))) return false;
    const saved = existing !== undefined && (await this.isToday(existing, now.day));
    // An earlier run of today may have had an incomplete listing and left old files.
    const untidy = isUntidy(listing, now.day);
    if (saved && !untidy && (await this.recordedOk(now.day))) return false;
    const today = existing ?? (await this.d.folder.create(folder, name));
    if (!saved) await this.write(today, now);
    // Reached only with today's file read back whole.
    const others = files.filter((file) => file.name !== name);
    await this.tidy({ files: [...others, today], complete }, now.day);
    return true;
  }

  /** Only a complete listing says what is old enough to go. */
  private async tidy({ files, complete }: FolderListing, today: Day): Promise<void> {
    if (complete) await this.prune(files, today);
    else this.d.logger.log('backup.listing.partial', { count: files.length });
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
   * Removes the daily files older than the 7th newest day with a whole one. A half or unreadable
   * file does not count, so it never pushes a good one out; two files of a day count once.
   */
  private async prune(files: FolderFile[], today: Day): Promise<void> {
    const whole = new Set<Day>();
    for (const { file, day } of datedFiles(files, today)) {
      if (whole.size >= KEPT && !whole.has(day)) await file.remove();
      else if (await this.readsWhole(file)) whole.add(day);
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
