/** Words of the daily backup and of restoring one: the Settings rows and the Restore sheet. */
import type { Day } from './dates';
import { shortDate } from './text';

const countOf = (count: number): string => `${count} ${count === 1 ? 'task' : 'tasks'}`;

/** The backup row of Settings. */
export const backupText = {
  name: 'Backup',
  noFolder: 'Choose a folder to save a copy every day',
  chooseFolder: 'Choose folder',
  changeFolder: 'Change folder',
  /** The folder picked is refused; the one before stays. */
  cannotSaveThere: "The app can't save there. Choose a folder in the phone's storage.",
  folder: (name: string) => `Saving to ${name}`,
  notYet: 'No backup yet',
  lastSaved: (day: Day) => `Last backup on ${shortDate(day)}`,
  lastFailed: (day: Day) => `Last backup failed on ${shortDate(day)}`,
};

/** The restore row of Settings and the Restore sheet (LLD §10.4). */
export const restoreText = {
  heading: 'Restore',
  note: 'Put your tasks and settings back as they were in a backup file',
  chooseFile: 'Choose file',
  /** The file picked: '24 Dec 2026, 16 tasks'. */
  fileSummary: (day: Day, count: number) =>
    `${shortDate(day)} ${day.slice(0, 4)}, ${countOf(count)}`,
  /** Above the titles that would be removed. */
  willRemove: (count: number) => {
    if (count === 0) return 'No tasks will be removed.';
    return count === 1 ? 'This task will be removed' : `These ${count} tasks will be removed`;
  },
  confirm: 'Restore',
  /** The removal list is no longer the one shown, so nothing was restored yet. */
  listChanged: 'The list of tasks to remove has changed. Check it again.',
  done: 'Restored from the backup',
  needsInternet: 'Connect to the internet to restore.',
  notABackup: "This isn't a backup from this app. Nothing was changed.",
  safetyCopyFailed:
    "A copy of your current tasks couldn't be saved, so nothing was restored. Try again.",
};
