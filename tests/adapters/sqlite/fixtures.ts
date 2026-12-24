import { afterEach, beforeEach } from '@jest/globals';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ExpoSqlDriver } from '../../../src/adapters/sqlite/expoSqlDriver';
import { NodeSqlDriver } from '../../../src/adapters/sqlite/nodeSqlDriver';
import { SqliteTaskStore } from '../../../src/adapters/sqlite/sqliteTaskStore';
import { clockOf, dayOf } from '../../../src/domain/dates';
import type { ClockPort } from '../../../src/ports/clock';
import type { SqlDriver } from '../../../src/ports/sql';
import type { StoredTask } from '../../../src/ports/store';
import { fakeExpoDatabase } from './fakeExpoDatabase';

export const fixedClock: ClockPort = {
  now: () => ({ ms: 1000, day: dayOf(2026, 12, 24), time: clockOf(14, 10) }),
};

export const task = (changes: Partial<StoredTask> = {}): StoredTask => ({
  id: '00000000-0000-4000-8000-000000000001',
  notionPageId: null,
  title: 'Water the plants',
  day: dayOf(2026, 12, 25),
  time: clockOf(9, 30),
  deadline: null,
  done: false,
  doneOn: null,
  notes: '',
  source: 'App',
  plainLabels: false,
  labels: { done: '', snooze: '', tomorrow: '', pick: '' },
  createdAt: 1,
  changedAt: 1,
  snoozedUntil: null,
  ...changes,
});

type Open = (path: string) => Promise<{ driver: SqlDriver; close(): void }>;

export const openFakeExpo: Open = async (path) => {
  const db = fakeExpoDatabase(path);
  return { driver: await ExpoSqlDriver.open(db), close: () => db.close() };
};

/** Both drivers pass the same tests (docs/CONVENTIONS.md section 3). */
export const DRIVERS: [string, Open][] = [
  [
    'NodeSqlDriver',
    async (path) => {
      const driver = new NodeSqlDriver(path);
      return { driver, close: () => driver.close() };
    },
  ],
  ['ExpoSqlDriver', openFakeExpo],
];

/** A fresh sandbox for every test of the enclosing `describe`. */
export function useSandbox(open: Open): () => ReturnType<typeof sandbox> {
  let box: ReturnType<typeof sandbox>;
  beforeEach(() => {
    box = sandbox(open);
  });
  afterEach(() => box.dispose());
  return () => box;
}

/** A database file in a temporary folder, with as many connections to it as asked for. */
export function sandbox(open: Open) {
  const folder = mkdtempSync(join(tmpdir(), 'backlog-'));
  const path = join(folder, 'backlog.db');
  const closers: (() => void)[] = [];
  return {
    path,
    async driver(): Promise<SqlDriver> {
      const opened = await open(path);
      closers.push(opened.close);
      return opened.driver;
    },
    async store(): Promise<SqliteTaskStore> {
      return SqliteTaskStore.open({ driver: await this.driver(), clock: fixedClock });
    },
    dispose(): void {
      closers.forEach((close) => close());
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
