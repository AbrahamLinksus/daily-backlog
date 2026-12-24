/** Numbered by `PRAGMA user_version`. Only the tables in use so far (LLD §3.3, §15). */
import type { SqlDriver } from '../../ports/sql';

const MIGRATIONS: readonly (readonly string[])[] = [
  [
    `CREATE TABLE tasks (
      id TEXT PRIMARY KEY,
      notion_page_id TEXT UNIQUE,
      title TEXT NOT NULL,
      day TEXT,
      time TEXT,
      deadline TEXT,
      done INTEGER NOT NULL,
      done_on TEXT,
      notes TEXT NOT NULL,
      source TEXT NOT NULL,
      plain_labels INTEGER NOT NULL,
      label_done TEXT NOT NULL,
      label_snooze TEXT NOT NULL,
      label_tomorrow TEXT NOT NULL,
      label_pick TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      changed_at INTEGER NOT NULL,
      snoozed_until INTEGER
    )`,
    'CREATE INDEX tasks_day_done ON tasks (day, done)',
    'CREATE INDEX tasks_done_done_on ON tasks (done, done_on)',
    'CREATE TABLE applied_actions (id TEXT PRIMARY KEY, at INTEGER NOT NULL)',
    'CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL)',
    'CREATE TABLE meta (key TEXT PRIMARY KEY, value INTEGER NOT NULL)',
    "INSERT INTO meta (key, value) VALUES ('store_seq', 0)",
  ],
];

/** All pending steps run in one transaction: a failure changes nothing (LLD §3.5). */
export function migrate(driver: SqlDriver): Promise<void> {
  return driver.write(async (tx) => {
    const [row] = await tx.read<{ user_version: number }>('PRAGMA user_version');
    const from = row?.user_version ?? 0;
    if (from >= MIGRATIONS.length) return;
    for (const statement of MIGRATIONS.slice(from).flat()) await tx.run(statement);
    await tx.run(`PRAGMA user_version = ${MIGRATIONS.length}`);
  });
}
