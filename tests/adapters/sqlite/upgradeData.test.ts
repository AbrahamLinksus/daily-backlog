/** An M1 database full of data goes to version 2: whole, interrupted, twice at once, or newer. */
import { describe, expect, it } from '@jest/globals';
import { spawnSync } from 'node:child_process';

import { migrate, MIGRATIONS } from '../../../src/adapters/sqlite/migrations';
import type { SqlDriver, SqlTx, SqlValue } from '../../../src/ports/sql';
import { DRIVERS, task, useSandbox } from './fixtures';
import { M1_SCHEMA } from './m1Schema';

const M1_DATA = [
  `INSERT INTO tasks VALUES ('a', NULL, 'Say "hi" 🌱', '2026-12-25', '09:30', '2026-12-31', 0,
    NULL, 'it''s', 'App', 0, 'd', 's', 't', 'p', 1, 2, 3)`,
  `INSERT INTO tasks VALUES ('b', 'page-b', 'Done one', NULL, NULL, NULL, 1, '2026-12-24', '',
    'Chat', 1, '', '', '', '', 4, 5, NULL)`,
  "INSERT INTO applied_actions VALUES ('act-1', 11), ('act-2', 12)",
  `INSERT INTO settings VALUES ('morning', '"07:15"'), ('characterSoundsOn', 'false'),
    ('selectedPackId', '"my-pack"'), ('gaveUpOn', '"2026-12-24"')`,
  "UPDATE meta SET value = 41 WHERE key = 'store_seq'",
  'PRAGMA user_version = 1',
];

const M1_TABLES = ['tasks', 'applied_actions', 'settings', 'meta'];

const asM1 = async (driver: SqlDriver) => {
  await driver.write(async (tx) => {
    for (const statement of [...M1_SCHEMA, ...M1_DATA]) await tx.run(statement);
  });
  return driver;
};

const rows = (driver: SqlDriver) =>
  Promise.all(M1_TABLES.map((t) => driver.read<object>(`SELECT * FROM ${t} ORDER BY 1`)));

const snapshot = async (driver: SqlDriver) => ({
  rows: await rows(driver),
  schema: await driver.read('SELECT name, sql FROM sqlite_master ORDER BY name'),
  version: await driver.read('PRAGMA user_version'),
});

/** The same driver, failing once `allowed` statements of a transaction have run. */
const breakingAfter = (driver: SqlDriver, allowed: number): SqlDriver => ({
  read: <T>(sql: string, args?: SqlValue[]) => driver.read<T>(sql, args),
  write: <T>(work: (tx: SqlTx) => Promise<T>) =>
    driver.write((tx) => {
      let ran = 0;
      return work({
        read: <R>(sql: string, args?: SqlValue[]) => tx.read<R>(sql, args),
        run: async (sql, args) => {
          if (ran === allowed) throw new Error('interrupted');
          ran += 1;
          await tx.run(sql, args);
        },
      });
    }),
});

/** Every statement after version 1, then the version number. */
const STEPS = [...MIGRATIONS.slice(1).flat(), `PRAGMA user_version = ${MIGRATIONS.length}`];

const KILLED = `
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(process.argv[1]);
  db.exec('BEGIN IMMEDIATE');
  for (const statement of JSON.parse(process.argv[2])) db.exec(statement);
  process.stdout.write('ran');
  process.kill(process.pid, 'SIGKILL');
`;

describe.each(DRIVERS)('upgrade with data on %s', (_name, open) => {
  const box = useSandbox(open);

  it('keeps every row and value, and fills the new columns with nothing', async () => {
    const driver = await asM1(await box().driver());
    const before = await rows(driver);

    await box().store();

    const added = { local_rev: 0, base_json: null, remote_edited_at: null, missing_since: null };
    const [tasks = [], ...others] = before;
    // A new connection: node:sqlite names the old columns on the first read after an ALTER.
    expect(await rows(await box().driver())).toEqual([
      tasks.map((t) => ({ ...t, ...added })),
      ...others,
    ]);
  });

  it('keeps settings, the chosen pack, applied actions and store_seq usable', async () => {
    await asM1(await box().driver());

    const store = await box().store();

    expect([await store.storeSeq(), (await store.all()).map((t) => t.id).sort()]).toEqual([
      41,
      ['a', 'b'],
    ]);
    expect([
      await store.setting('selectedPackId'),
      await store.setting('characterSoundsOn'),
    ]).toEqual(['my-pack', false]);
    expect([await store.setting('morning'), await store.setting('gaveUpOn')]).toEqual([
      '07:15',
      '2026-12-24',
    ]);
    expect(await store.mutate((tx) => tx.markActionApplied('act-1'))).toBe(false);
  });
});

describe.each(DRIVERS)('first edits after an upgrade on %s', (_name, open) => {
  const box = useSandbox(open);

  it('queues a migrated task at its next edit: create without a page, update with one', async () => {
    await asM1(await box().driver());
    const store = await box().store();

    const queued = await store.mutate(async (tx) => {
      await tx.enqueue('a', 'update', 50);
      await tx.enqueue('b', 'update', 51);
      return tx.outbox.all();
    });

    expect(queued.map((e) => [e.taskId, e.op, e.pageId, e.rev])).toEqual([
      ['a', 'create', null, 1],
      ['b', 'update', 'page-b', 1],
    ]);
  });
});

describe.each(DRIVERS)('upgrade interrupted on %s', (_name, open) => {
  const box = useSandbox(open);

  it.each(STEPS.map((_, n) => n))('by an error after %i statements changes nothing', async (n) => {
    const driver = await asM1(await box().driver());
    const before = await snapshot(driver);

    await expect(migrate(breakingAfter(driver, n))).rejects.toThrow('interrupted');

    expect(await snapshot(driver)).toEqual(before);
    await migrate(driver);
    expect(await driver.read('PRAGMA user_version')).toEqual([{ user_version: 3 }]);
  });

  it.each([1, Math.ceil(STEPS.length / 2), STEPS.length])(
    'by the process being killed after %i statements changes nothing',
    async (n) => {
      const driver = await asM1(await box().driver());
      const before = await snapshot(driver);
      const args = ['-e', KILLED, box().path, JSON.stringify(STEPS.slice(0, n))];

      const child = spawnSync(process.execPath, args, { encoding: 'utf8' });

      expect(child.stdout).toBe('ran');
      expect(await snapshot(await box().driver())).toEqual(before);
      await box().store();
      expect(await driver.read('PRAGMA user_version')).toEqual([{ user_version: 3 }]);
    },
  );
});

describe.each(DRIVERS)('opening on %s', (_name, open) => {
  const box = useSandbox(open);

  it('twice at once on an M1 file upgrades it once and keeps the data', async () => {
    const driver = await asM1(await box().driver());

    const [first, second] = await Promise.all([box().store(), box().store()]);

    expect([(await first.all()).length, await second.storeSeq()]).toEqual([2, 41]);
    expect(await driver.read('PRAGMA user_version')).toEqual([{ user_version: 3 }]);
  });

  it('a database newer than the app keeps its version, extra data and rows', async () => {
    await (await box().store()).mutate((tx) => tx.put(task()));
    const driver = await box().driver();
    await driver.write((tx) => tx.run('ALTER TABLE tasks ADD COLUMN later TEXT'));
    await driver.write((tx) => tx.run("UPDATE tasks SET later = 'kept'"));
    await driver.write((tx) => tx.run('PRAGMA user_version = 4'));

    const store = await box().store();
    await store.mutate((tx) => tx.put(task({ title: 'Edited by the older app' })));

    expect(await driver.read('SELECT title, later FROM tasks')).toEqual([
      { title: 'Edited by the older app', later: 'kept' },
    ]);
    expect(await driver.read('PRAGMA user_version')).toEqual([{ user_version: 4 }]);
  });
});
