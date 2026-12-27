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
import type { FolderFile, FolderListing } from '../ports/files';
import { errorCode } from './errorCode';
import { readSettings } from './readSettings';
import { Restore, type OpenedBackup, type RestoreDeps, type Restored } from './restore';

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

/**
 * Today's file as this process last left it, in memory only. A folder can list late, so its own
 * word that the file is missing is not taken until the file itself does not read.
 */
interface Done {
  key: string;
  file: FolderFile;
  /** The old files were looked through today. */
  tidied: boolean;
}

export class Backup {
  /** The daily runs, folder choices and restores, one at a time. */
  private last: Promise<unknown> = Promise.resolve();
  private readonly restoring: Restore;
  private done: Done | null = null;

  constructor(private readonly d: RestoreDeps) {
    this.restoring = new Restore(d, (job) => this.inTurn(job));
  }

  /**
   * The address of the file the owner picks for `open`; null if they close the picker, or if
   * another picker is open. Throws `FilePickerError`.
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
   * A new folder has no result yet. Nothing changes if the picker is closed, another picker is
   * open, a newer choice was made meanwhile, or the folder is refused (`FolderNotSupportedError`).
   * Saved after any run under way, which would otherwise record its result against the new folder.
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
      if (!(await this.bringUpToDate(folder, now))) return;
    } catch (error) {
      await this.record(now.day, false);
      throw error;
    }
    await this.record(now.day, true);
  }

  /** False if an earlier run of today left nothing to do. */
  private async bringUpToDate(folder: string, now: Now): Promise<boolean> {
    const { key, name, listing, existing, saved, tidied } = await this.look(folder, now.day);
    const { files, complete } = listing;
    const ok = await this.recordedOk(now.day);
    // Saved earlier today, and not listed yet: another file of that name would be made.
    if (!complete && !existing && ok) return false;
    const today = existing ?? (await this.d.folder.create(folder, name));
    // An earlier run of today may have had an incomplete listing and left old files.
    if (saved && ok && (tidied || !isUntidy(listing, now.day))) {
      this.done = { key, file: today, tidied };
      return false;
    }
    if (!saved) await this.write(today, now);
    // Reached only with today's file read back whole.
    const others = files.filter((file) => file.name !== name);
    await this.tidy({ files: [...others, today], complete }, now.day);
    this.done = { key, file: today, tidied: complete };
    return true;
  }

  /** What the folder holds now, and whether today's file is in it and whole. */
  private async look(folder: string, day: Day) {
    const key = `${folder} ${day}`;
    const known = this.done?.key === key ? this.done : null;
    // Listed once a run: each listing asks Android about every file.
    const listing = await this.d.folder.files(folder);
    const name = backupName(day);
    const listed = listing.files.find((file) => file.name === name);
    const existing = listed ?? (await this.stillThere(known));
    const saved = existing !== undefined && (await this.isToday(existing, day));
    return { key, name, listing, existing, saved, tidied: known?.tidied ?? false };
  }

  /** The file an earlier run left, if it can still be read. */
  private async stillThere(known: Done | null): Promise<FolderFile | undefined> {
    return known && (await this.readsWhole(known.file)) ? known.file : undefined;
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

  private async record(day: Day, ok: boolean): Promise<void> {
    const last = await this.d.store.setting('lastBackup');
    // Unchanged: saving it again would only look like a change to the store.
    if (last?.day === day && last.ok === ok) return;
    await this.d.store.mutate((tx) => tx.setSetting('lastBackup', { day, ok }));
  }
}
