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
  cannotSaveThere: "The app can't save there. Choose another folder.",
  folder: (name: string) => `Saving to ${name}`,
  /** For a folder whose address does not say its name, as a cloud folder's. */
  chosenFolder: 'the folder you chose',
  /** The picker's own Downloads entry. */
  downloads: 'Downloads',
  notYet: 'No backup yet',
  lastSaved: (day: Day) => `Last backup on ${shortDate(day)}`,
  lastFailed: (day: Day) => `Last backup failed on ${shortDate(day)}`,
};

/** The removal list is no longer the one shown, so nothing was restored yet. */
const listChanged = 'The list of tasks to remove has changed. Check it again.';

/** The restore row of Settings and the Restore sheet (LLD §10.4). */
export const restoreText = {
  heading: 'Restore',
  note: 'Put your tasks and settings back as they were in a backup file',
  chooseFile: 'Choose file',
  reading: 'Reading the file',
  /** The picker could not be used, or the file could not be read or compared. */
  openFailed: "The file couldn't be opened. Try again.",
  restoring: 'Restoring',
  /** The file picked: '24 Dec 2026, 16 tasks'. */
  fileSummary: (day: Day, count: number) =>
    `${shortDate(day)} ${day.slice(0, 4)}, ${countOf(count)}`,
  /** Said whenever it asks, with or without tasks to remove (D-95). */
  goesBack: 'Your tasks and settings will go back to how they were in this file.',
  /** Above the titles that would be removed. */
  willRemove: (count: number) => {
    if (count === 0) return 'No tasks will be removed.';
    return count === 1 ? 'This task will be removed' : `These ${count} tasks will be removed`;
  },
  confirm: 'Restore',
  listChanged,
  /** The same as a message, with the sheet closed: it has to say what it is about. */
  listChangedAway: `Restore: ${listChanged}`,
  done: 'Restored from the backup',
  needsInternet: 'Connect to the internet to restore.',
  notRead: "Couldn't get the latest from Notion, so nothing was restored. Try again.",
  syncRunning:
    "Couldn't sync with Notion just now, perhaps because a sync is already running. Nothing was restored. Try again in a few minutes.",
  notABackup: "This isn't a backup from this app. Nothing was changed.",
  safetyCopyFailed:
    "A copy of your current tasks couldn't be saved, so nothing was restored. Try again.",
};
