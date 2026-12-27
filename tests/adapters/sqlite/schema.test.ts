/** The real schema of a migrated file against LLD §3.3, column by column. */
import { describe, expect, it } from '@jest/globals';

import { ExpoSqlDriver } from '../../../src/adapters/sqlite/expoSqlDriver';
import { migrate } from '../../../src/adapters/sqlite/migrations';
import type { SqlDriver } from '../../../src/ports/sql';
import { NodeSqlDriver } from '../../../src/adapters/sqlite/nodeSqlDriver';
import { fakeExpoDatabase } from './fakeExpoDatabase';
import { DRIVERS, sandbox, useSandbox } from './fixtures';

/**
 * `name:type`, with `!` for NOT NULL, `*n` for the n-th primary key column and `=x` for a default.
 * SQLite leaves a text primary key without NOT NULL.
 */
const COLUMNS: Record<string, string> = {
  tasks:
    'id:TEXT*1 notion_page_id:TEXT title:TEXT! day:TEXT time:TEXT deadline:TEXT done:INTEGER! ' +
    'done_on:TEXT notes:TEXT! source:TEXT! plain_labels:INTEGER! label_done:TEXT! ' +
    'label_snooze:TEXT! label_tomorrow:TEXT! label_pick:TEXT! created_at:INTEGER! ' +
    'changed_at:INTEGER! snoozed_until:INTEGER local_rev:INTEGER!=0 base_json:TEXT ' +
    'remote_edited_at:TEXT missing_since:INTEGER',
  outbox:
    'seq:INTEGER*1 task_id:TEXT! page_id:TEXT op:TEXT! rev:INTEGER! full:INTEGER! ' +
    'changed_at:INTEGER! state:TEXT! sent_at:INTEGER attempts:INTEGER! next_try_at:INTEGER ' +
    'error:TEXT sent_title:TEXT',
  applied_actions: 'id:TEXT*1 at:INTEGER!',
  settings: 'key:TEXT*1 value_json:TEXT!',
  meta: 'key:TEXT*1 value:INTEGER!',
  packs: 'id:TEXT*1 name:TEXT! origin:TEXT!',
  pack_pictures:
    'pack_id:TEXT! state:TEXT! file:TEXT! still_file:TEXT mirror:INTEGER! width:INTEGER! ' +
    'height:INTEGER! animated:INTEGER!',
  pack_sounds:
    'pack_id:TEXT! state:TEXT! file:TEXT! hash:TEXT! type:TEXT! bytes:INTEGER! duration_ms:INTEGER!',
  included_seen: 'asset_name:TEXT*1',
};

const UNIQUE: Record<string, string[]> = {
  tasks: ['id', 'notion_page_id'],
  outbox: ['task_id'],
  applied_actions: ['id'],
  settings: ['key'],
  meta: ['key'],
  packs: ['id', 'name'],
  pack_pictures: ['pack_id,state'],
  pack_sounds: ['pack_id,state'],
  included_seen: ['asset_name'],
};

interface Column {
  name: string;
  type: string;
  notnull: number;
  pk: number;
  dflt_value: string | null;
}

const describeColumn = (c: Column): string =>
  `${c.name}:${c.type}${c.notnull ? '!' : ''}${c.pk ? `*${c.pk}` : ''}` +
  (c.dflt_value === null ? '' : `=${c.dflt_value}`);

const migrated = async (driver: SqlDriver) => {
  await migrate(driver);
  return driver;
};

const indexColumns = async (driver: SqlDriver, index: string) =>
  (await driver.read<{ name: string }>(`SELECT name FROM pragma_index_info('${index}')`))
    .map((c) => c.name)
    .join();

const put = (driver: SqlDriver, sql: string) => driver.write((tx) => tx.run(sql));

describe.each(DRIVERS)('schema columns on %s', (_name, open) => {
  const box = useSandbox(open);

  it.each(Object.entries(COLUMNS))('%s has exactly these columns', async (table, expected) => {
    const driver = await migrated(await box().driver());

    const columns = await driver.read<Column>(`SELECT * FROM pragma_table_info('${table}')`);

    expect(columns.map(describeColumn).join(' ')).toBe(expected);
  });

  it.each(Object.entries(UNIQUE))('%s is unique on the expected columns', async (table, want) => {
    const driver = await migrated(await box().driver());

    const indexes = await driver.read<{ name: string }>(
      `SELECT name FROM pragma_index_list('${table}') WHERE "unique" = 1`,
    );
    const found = await Promise.all(indexes.map((i) => indexColumns(driver, i.name)));

    expect(found.sort()).toEqual(want);
  });
});

describe.each(DRIVERS)('schema indexes and links on %s', (_name, open) => {
  const box = useSandbox(open);

  it('has the three indexes of the LLD and no other', async () => {
    const driver = await migrated(await box().driver());

    const made = await driver.read<{ name: string; tbl_name: string }>(
      "SELECT name, tbl_name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL",
    );
    const found = await Promise.all(
      made.map(async (i) => `${i.tbl_name}(${await indexColumns(driver, i.name)})`),
    );

    expect(found.sort()).toEqual([
      'outbox(state,next_try_at,seq)',
      'tasks(day,done)',
      'tasks(done,done_on)',
    ]);
  });

  it('links only the pack tables, to packs, deleting with the pack', async () => {
    const driver = await migrated(await box().driver());
    const links: string[] = [];

    for (const table of Object.keys(COLUMNS)) {
      const keys = await driver.read<Record<string, string>>(
        `SELECT * FROM pragma_foreign_key_list('${table}')`,
      );
      links.push(...keys.map((k) => `${table}.${k.from}>${k.table}.${k.to} ${k.on_delete}`));
    }

    expect(links).toEqual([
      'pack_pictures.pack_id>packs.id CASCADE',
      'pack_sounds.pack_id>packs.id CASCADE',
    ]);
  });
});

describe.each(DRIVERS)('schema constraints in use on %s', (_name, open) => {
  const box = useSandbox(open);
  const sound = (pack: string) =>
    `INSERT INTO pack_sounds VALUES ('${pack}', 'started', 'a.ogg', 'h', 'ogg', 1, 1)`;

  it('a writing connection enforces the pack link and one sound per state', async () => {
    const driver = await migrated(await box().driver());
    await put(driver, "INSERT INTO packs VALUES ('p', 'Plain', 'made')");
    await put(driver, sound('p'));

    await expect(put(driver, sound('p'))).rejects.toThrow(/UNIQUE/);
    await expect(put(driver, sound('nobody'))).rejects.toThrow(/FOREIGN KEY/);
    await put(driver, "DELETE FROM packs WHERE id = 'p'");

    expect(await driver.read('SELECT * FROM pack_sounds')).toEqual([]);
  });

  it('the file is in WAL mode and a writer checks links', async () => {
    const driver = await migrated(await box().driver());

    const mode = await driver.read('PRAGMA journal_mode');
    const links = await driver.write((tx) => tx.read('PRAGMA foreign_keys'));

    expect([mode, links]).toEqual([[{ journal_mode: 'wal' }], [{ foreign_keys: 1 }]]);
  });
});

describe('how long a writer waits', () => {
  const unused = async () => Promise.reject(new Error('unused'));

  it('NodeSqlDriver sets 5 seconds on the connection that writes', async () => {
    const box = sandbox(unused);
    const driver = new NodeSqlDriver(box.path);

    const wait = await driver.write((tx) => tx.read('PRAGMA busy_timeout'));

    expect(wait).toEqual([{ timeout: 5000 }]);
    driver.close();
    box.dispose();
  });

  it('ExpoSqlDriver sets 5 seconds in every exclusive transaction', async () => {
    const box = sandbox(unused);
    const db = fakeExpoDatabase(box.path);
    const ran: string[] = [];
    const driver = await ExpoSqlDriver.open({
      ...db,
      withExclusiveTransactionAsync: (work) =>
        db.withExclusiveTransactionAsync((txn) =>
          work({ ...txn, execAsync: (sql) => (ran.push(sql), txn.execAsync(sql)) }),
        ),
    });

    await driver.write(async () => {});

    expect(ran.join()).toContain('PRAGMA busy_timeout=5000');
    db.close();
    box.dispose();
  });
});
