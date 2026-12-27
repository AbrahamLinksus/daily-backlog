/** A version 2 database gets `outbox.sent_title` (D-89); every row stays as it was. */
import { describe, expect, it } from '@jest/globals';

import { migrate, MIGRATIONS } from '../../../src/adapters/sqlite/migrations';
import type { SqlDriver } from '../../../src/ports/sql';
import { DRIVERS, useSandbox } from './fixtures';

const V2 = [
  ...(MIGRATIONS[0] ?? []),
  ...(MIGRATIONS[1] ?? []),
  `INSERT INTO tasks VALUES ('a', 'page-a', 'One', '2026-12-25', '09:30', NULL, 0, NULL, 'n',
    'App', 0, '', '', '', '', 1, 2, 3, 4, '{"made":"up"}', '2026-12-24T10:00:00.000Z', 5)`,
  `INSERT INTO outbox VALUES (7, 'a', 'page-a', 'update', 4, 1, 100, 'sending', 101, 2, 102, 'x')`,
  `INSERT INTO outbox VALUES (9, 'b', NULL, 'create', 1, 0, 200, 'uncertain', 201, 1, NULL, NULL)`,
  "INSERT INTO meta (key, value) VALUES ('sync_lease', 11)",
  'PRAGMA user_version = 2',
];

const rows = (driver: SqlDriver) =>
  Promise.all(
    ['tasks', 'outbox', 'meta', 'settings'].map((table) =>
      driver.read<object>(`SELECT * FROM ${table} ORDER BY 1`),
    ),
  );

describe.each(DRIVERS)('upgrade from version 2 on %s', (_name, open) => {
  const box = useSandbox(open);

  it('adds an empty sent_title and leaves every row as it is', async () => {
    const driver = await box().driver();
    await driver.write(async (tx) => {
      for (const statement of V2) await tx.run(statement);
    });
    const [tasks, outbox = [], meta, settings] = await rows(driver);

    await migrate(driver);

    // A new connection: node:sqlite names the old columns on the first read after an ALTER.
    const after = await box().driver();
    expect(await rows(after)).toEqual([
      tasks,
      outbox.map((row) => ({ ...row, sent_title: null })),
      meta,
      settings,
    ]);
    expect(await after.read('PRAGMA user_version')).toEqual([{ user_version: 3 }]);
  });
});
