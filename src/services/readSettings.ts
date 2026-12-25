import type { Settings } from '../domain/settings';
import type { TaskStore } from '../ports/store';

/** Every setting, read without changing the store. */
export async function readSettings(store: TaskStore): Promise<Settings> {
  const read = <K extends keyof Settings>(key: K) => store.setting(key);
  return {
    morning: await read('morning'),
    evening: await read('evening'),
    remindersOn: await read('remindersOn'),
    hideNamesOnWidget: await read('hideNamesOnWidget'),
    characterSoundsOn: await read('characterSoundsOn'),
    selectedPackId: await read('selectedPackId'),
    gaveUpOn: await read('gaveUpOn'),
    dataSourceId: await read('dataSourceId'),
    databaseName: await read('databaseName'),
    backupFolderUri: await read('backupFolderUri'),
    lastBackup: await read('lastBackup'),
    sync: await read('sync'),
  };
}
