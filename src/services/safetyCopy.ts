/** The copies of the current tasks made before a restore writes over them (LLD §10.5). */
import {
  buildBackup,
  parseBackup,
  rangeStart,
  serializeBackup,
  type BackupSettings,
} from '../domain/backup/format';
import type { Day, Now } from '../domain/dates';
import { BackupNotSavedError, SafetyCopyError } from '../domain/errors';
import type { Task } from '../domain/task';
import type { FolderAccess, FolderFile } from '../ports/files';
import type { Logger } from '../ports/logger';
import type { SafetyCopies } from '../ports/restore';
import type { TaskStore } from '../ports/store';
import { errorCode } from './errorCode';

const KEPT = 2;
const PRIVATE_NAME = /^before-restore-(\d+)\.json$/;

export interface SafetyCopyDeps {
  copies: SafetyCopies;
  folder: FolderAccess;
  store: TaskStore;
  logger: Pick<Logger, 'log'>;
}

const madeAt = (name: string): number => Number(PRIVATE_NAME.exec(name)?.[1] ?? 0);

/** Every task, so that a done task older than a daily file holds is copied too. */
function copyText(tasks: Task[], settings: BackupSettings, now: Now): string {
  const from = tasks.reduce<Day>(
    (first, t) => (t.doneOn !== null && t.doneOn < first ? t.doneOn : first),
    rangeStart(now.day),
  );
  const text = serializeBackup(buildBackup(tasks, settings, now, from));
  if (!parseBackup(text)) throw new BackupNotSavedError();
  return text;
}

async function writeWhole(file: FolderFile, text: string): Promise<void> {
  await file.write(text);
  if ((await file.read()) !== text) throw new BackupNotSavedError();
}

/** What a copy holds, apart from when it was made; null if it is not whole. */
async function contentOf(file: FolderFile): Promise<string | null> {
  try {
    const copy = parseBackup(await file.read());
    return copy && JSON.stringify([copy.tasks, copy.settings]);
  } catch {
    return null;
  }
}

async function privateCopy(d: SafetyCopyDeps, text: string, now: Now): Promise<FolderFile> {
  const taken = new Set((await d.copies.files()).map((f) => f.name));
  let at = now.ms;
  while (taken.has(`before-restore-${at}.json`)) at += 1;
  const file = await d.copies.create(`before-restore-${at}.json`);
  try {
    await writeWhole(file, text);
  } catch (error) {
    // A half file, which on a full phone each new try would add to.
    await file.remove().catch(() => {});
    throw error;
  }
  return file;
}

/**
 * For the owner to reach. Without it the private copy still stands, so a failure is only logged.
 * `earlier` is the file of this restore's last attempt, which the new one takes the place of.
 */
async function folderCopy(
  d: SafetyCopyDeps,
  text: string,
  now: Now,
  earlier: FolderFile | null,
): Promise<FolderFile | null> {
  let made: FolderFile | null = null;
  try {
    const folder = await d.store.setting('backupFolderUri');
    if (folder === null) return earlier;
    const name = `backlog-${now.day}-before-restore-${now.time.replace(':', '')}.json`;
    made = earlier?.name === name ? earlier : await d.folder.create(folder, name);
    await writeWhole(made, text);
  } catch (error) {
    d.logger.log('restore.folder_copy_failed', { code: errorCode(error) });
    await made?.remove().catch(() => {});
    return made === earlier ? null : earlier;
  }
  // By itself: an earlier file that cannot be removed must not cost the new one.
  if (made !== earlier) {
    await earlier?.remove().catch((error: unknown) => {
      d.logger.log('restore.folder_copy_failed', { code: errorCode(error) });
    });
  }
  return made;
}

/** The safety copies of one restore, over all its attempts. */
export class RestoreCopy {
  private own: { file: FolderFile; text: string } | null = null;
  private inFolder: FolderFile | null = null;
  private kept = false;

  constructor(private readonly d: SafetyCopyDeps) {}

  /**
   * Throws `SafetyCopyError` when the private copy is not saved whole. Removes only the copy of an
   * earlier attempt of this restore, and only once the new one is saved.
   */
  async save(tasks: Task[], settings: BackupSettings, now: Now): Promise<void> {
    let text: string;
    try {
      text = copyText(tasks, settings, now);
      const earlier = this.own;
      this.own = { file: await privateCopy(this.d, text, now), text };
      await this.remove(earlier ? [earlier.file] : []);
    } catch (error) {
      this.d.logger.log('restore.copy_failed', { code: errorCode(error) });
      // No cause: the library's message can hold a path.
      throw new SafetyCopyError('The safety copy was not saved.');
    }
    this.inFolder = await folderCopy(this.d, text, now, this.inFolder);
  }

  /** The restore was saved, or may have been: its copy stays. */
  keep(): void {
    this.kept = true;
  }

  /**
   * For the end of every restore. One that saved nothing takes its copy away: the phone still holds
   * those tasks, and after the next edit the copy would count as a different one and push out an
   * older copy. The file in the backup folder stays.
   */
  async discardUnlessKept(): Promise<void> {
    if (!this.kept && this.own) await this.remove([this.own.file]);
  }

  /**
   * Only for a restore that was saved. Keeps its copy and the newest other whole one that holds
   * something else: a restore that failed leaves a copy of the same tasks, which must not push out
   * an older one. Never fails, as the restore is done.
   */
  async pruneOlder(): Promise<void> {
    const own = this.own;
    if (!own) return;
    try {
      const saved = parseBackup(own.text);
      const same = saved && JSON.stringify([saved.tasks, saved.settings]);
      const others = (await this.d.copies.files())
        .filter((f) => PRIVATE_NAME.test(f.name) && f.name !== own.file.name)
        .sort((a, b) => madeAt(b.name) - madeAt(a.name));
      let kept = 1;
      for (const file of others) {
        const content = kept < KEPT ? await contentOf(file) : null;
        if (content !== null && content !== same) kept += 1;
        else await this.remove([file]);
      }
    } catch (error) {
      this.d.logger.log('restore.prune_failed', { code: errorCode(error) });
    }
  }

  /** A copy that cannot be removed only stays. */
  private async remove(files: FolderFile[]): Promise<void> {
    for (const file of files) {
      try {
        await file.remove();
      } catch (error) {
        this.d.logger.log('restore.prune_failed', { code: errorCode(error) });
      }
    }
  }
}
