import { openDatabaseAsync } from 'expo-sqlite';

import { ExpoSqlDriver } from './expoSqlDriver';

/** `backlog.db` is opened only by TypeScript (LLD §3.3). */
export async function openExpoSqlDriver(name = 'backlog.db'): Promise<ExpoSqlDriver> {
  return ExpoSqlDriver.open(await openDatabaseAsync(name));
}
