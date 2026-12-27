/** Numbered by `PRAGMA user_version` (LLD §3.3). A released step is never changed. */
import type { SqlDriver } from '../../ports/sql';

export const MIGRATIONS: readonly (readonly string[])[] = [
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
  [
    'ALTER TABLE tasks ADD COLUMN local_rev INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE tasks ADD COLUMN base_json TEXT',
    'ALTER TABLE tasks ADD COLUMN remote_edited_at TEXT',
    'ALTER TABLE tasks ADD COLUMN missing_since INTEGER',
    // No foreign key to tasks: a trashed task's change outlives its row.
    `CREATE TABLE outbox (
      seq INTEGER PRIMARY KEY,
      task_id TEXT NOT NULL UNIQUE,
      page_id TEXT,
      op TEXT NOT NULL,
      rev INTEGER NOT NULL,
      full INTEGER NOT NULL,
      changed_at INTEGER NOT NULL,
      state TEXT NOT NULL,
      sent_at INTEGER,
      attempts INTEGER NOT NULL,
      next_try_at INTEGER,
      error TEXT
    )`,
    'CREATE INDEX outbox_state_next_try_at_seq ON outbox (state, next_try_at, seq)',
    'CREATE TABLE packs (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, origin TEXT NOT NULL)',
    `CREATE TABLE pack_pictures (
      pack_id TEXT NOT NULL REFERENCES packs (id) ON DELETE CASCADE,
      state TEXT NOT NULL,
      file TEXT NOT NULL,
      still_file TEXT,
      mirror INTEGER NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      animated INTEGER NOT NULL,
      UNIQUE (pack_id, state)
    )`,
    `CREATE TABLE pack_sounds (
      pack_id TEXT NOT NULL REFERENCES packs (id) ON DELETE CASCADE,
      state TEXT NOT NULL,
      file TEXT NOT NULL,
      hash TEXT NOT NULL,
      type TEXT NOT NULL,
      bytes INTEGER NOT NULL,
      duration_ms INTEGER NOT NULL,
      UNIQUE (pack_id, state)
    )`,
    'CREATE TABLE included_seen (asset_name TEXT PRIMARY KEY)',
  ],
  // The title a create was sent with, until it is confirmed or dropped (D-89).
  ['ALTER TABLE outbox ADD COLUMN sent_title TEXT'],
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
