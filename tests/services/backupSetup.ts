/** `Backup` on the real store, with a folder in memory. */
import { afterEach, beforeEach } from '@jest/globals';

import { buildBackup, serializeBackup } from '../../src/domain/backup/format';
import { clockOf, dayOf, type Day } from '../../src/domain/dates';
import { Backup } from '../../src/services/backup';
import { openFakeExpo, sandbox, task } from '../adapters/sqlite/fixtures';
import { FakeClock, FakeLogger } from '../fakes/fakes';
import { FakeFolder, FOLDER } from '../fakes/fakeFolder';

let box: ReturnType<typeof sandbox>;

/** A new database file for every test of the calling file. */
export function freshDatabases(): void {
  beforeEach(() => {
    box = sandbox(openFakeExpo);
  });
  afterEach(() => box.dispose());
}

/** A second connection to the same database file. */
export const connect = () => box.driver();

export const TODAY = 'backlog-2026-12-24.json';
const SETTINGS = {
  morning: clockOf(8, 0),
  evening: clockOf(21, 0),
  remindersOn: true,
  hideNamesOnWidget: false,
  characterSoundsOn: true,
};
export const nameOf = (date: number) => `backlog-2026-12-${String(date).padStart(2, '0')}.json`;
export const good = (date: number) =>
  serializeBackup(
    buildBackup([], SETTINGS, { ms: 1, day: dayOf(2026, 12, date), time: clockOf(9, 0) }),
  );

export async function setup(chosen = true) {
  const store = await box.store();
  const folder = new FakeFolder();
  const clock = new FakeClock();
  const logger = new FakeLogger();
  const backup = new Backup({ store, folder, clock, logger });
  await store.mutate(async (tx) => {
    await tx.put(task());
    if (chosen) await tx.setSetting('backupFolderUri', FOLDER);
  });
  const last = () => store.setting('lastBackup');
  /** Good backups of the days before today. */
  const older = (...dates: number[]) => dates.forEach((d) => folder.files.set(nameOf(d), good(d)));
  return { store, folder, clock, logger, backup, last, older };
}

export const days = (folder: FakeFolder) => [...folder.files.keys()].sort();
export const ok = { day: '2026-12-24' as Day, ok: true };
export const failed = { day: '2026-12-24' as Day, ok: false };
