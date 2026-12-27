/** A phone that has the M1 database keeps its data (LLD §3.3, §3.5). */
import { describe, expect, it } from '@jest/globals';

import { migrate, MIGRATIONS } from '../../../src/adapters/sqlite/migrations';
import { upsertTask } from '../../../src/adapters/sqlite/taskRow';
import { StoreBusyError } from '../../../src/domain/errors';
import type { SqlDriver } from '../../../src/ports/sql';
import { DRIVERS, task, useSandbox } from './fixtures';
import { M1_SCHEMA } from './m1Schema';

/** The database as the M1 build left it, with one task. */
const asM1 = (driver: SqlDriver) =>
  driver.write(async (tx) => {
    for (const statement of M1_SCHEMA) await tx.run(statement);
    const { sql, args } = upsertTask(task());
    await tx.run(sql, args);
    await tx.run('PRAGMA user_version = 1');
  });

const schema = (driver: SqlDriver) =>
  driver.read<{ name: string; sql: string }>(
    'SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name',
  );

const columns = async (driver: SqlDriver, table: string) =>
  (await driver.read<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`)).map(
    (c) => c.name,
  );

/** Every column of LLD §3.3. */
const TABLES: Record<string, string> = {
  tasks:
    'id notion_page_id title day time deadline done done_on notes source plain_labels label_done ' +
    'label_snooze label_tomorrow label_pick created_at changed_at snoozed_until local_rev ' +
    'base_json remote_edited_at missing_since',
  outbox:
    'seq task_id page_id op rev full changed_at state sent_at attempts next_try_at error sent_title',
  applied_actions: 'id at',
  settings: 'key value_json',
  meta: 'key value',
  packs: 'id name origin',
  pack_pictures: 'pack_id state file still_file mirror width height animated',
  pack_sounds: 'pack_id state file hash type bytes duration_ms',
  included_seen: 'asset_name',
};

const INDEXES = [
  ['tasks_day_done', 'day,done'],
  ['tasks_done_done_on', 'done,done_on'],
  ['outbox_state_next_try_at_seq', 'state,next_try_at,seq'],
] as const;

/** Without the layout, which may change. */
const flat = (sql: string) => sql.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')');

describe('released migrations', () => {
  it('migration 1 is still what the M1 build ran', () => {
    expect(MIGRATIONS[0]?.map(flat)).toEqual(M1_SCHEMA.map(flat));
  });
});

describe.each(DRIVERS)('schema on %s', (_name, open) => {
  const box = useSandbox(open);

  it.each(Object.entries(TABLES))('migrate creates %s with its columns', async (table, names) => {
    const driver = await box().driver();

    await migrate(driver);

    expect(await columns(driver, table)).toEqual(names.split(' '));
  });

  it.each(INDEXES)('migrate creates the index %s', async (index, names) => {
    const driver = await box().driver();

    await migrate(driver);

    const found = await driver.read<{ name: string }>(
      `SELECT name FROM pragma_index_info('${index}')`,
    );
    expect(found.map((c) => c.name).join()).toBe(names);
  });
});

describe.each(DRIVERS)('upgrade from M1 on %s', (_name, open) => {
  const box = useSandbox(open);

  it('open keeps the task and store_seq and queues nothing', async () => {
    await asM1(await box().driver());

    const store = await box().store();

    expect([await store.all(), await store.storeSeq()]).toEqual([[task()], 0]);
    expect(await store.mutate((tx) => tx.outbox.all())).toEqual([]);
  });

  it('migrate when its last statement cannot run changes nothing', async () => {
    const driver = await box().driver();
    await asM1(driver);
    await driver.write((tx) => tx.run('CREATE TABLE included_seen (old TEXT)'));
    const before = await schema(driver);

    await expect(migrate(driver)).rejects.toThrow(/included_seen/);

    expect(await schema(driver)).toEqual(before);
    expect(await driver.read('PRAGMA user_version')).toEqual([{ user_version: 1 }]);
    expect(await driver.read('SELECT title FROM tasks')).toEqual([{ title: task().title }]);
  });

  it('open while another holds the lock throws StoreBusyError and changes nothing', async () => {
    const driver = await box().driver();
    await asM1(driver);
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const holder = driver.write(() => held);

    await expect(box().store()).rejects.toThrow(StoreBusyError);
    release();
    await holder;

    expect(await driver.read('PRAGMA user_version')).toEqual([{ user_version: 1 }]);
  }, 30_000);
});
