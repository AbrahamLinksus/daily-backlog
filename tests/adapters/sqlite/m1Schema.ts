/** Migration 1 as released on main, copied so that a change to it shows here. */
export const M1_SCHEMA = [
  `CREATE TABLE tasks (id TEXT PRIMARY KEY, notion_page_id TEXT UNIQUE, title TEXT NOT NULL,
    day TEXT, time TEXT, deadline TEXT, done INTEGER NOT NULL, done_on TEXT, notes TEXT NOT NULL,
    source TEXT NOT NULL, plain_labels INTEGER NOT NULL, label_done TEXT NOT NULL,
    label_snooze TEXT NOT NULL, label_tomorrow TEXT NOT NULL, label_pick TEXT NOT NULL,
    created_at INTEGER NOT NULL, changed_at INTEGER NOT NULL, snoozed_until INTEGER)`,
  'CREATE INDEX tasks_day_done ON tasks (day, done)',
  'CREATE INDEX tasks_done_done_on ON tasks (done, done_on)',
  'CREATE TABLE applied_actions (id TEXT PRIMARY KEY, at INTEGER NOT NULL)',
  'CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL)',
  'CREATE TABLE meta (key TEXT PRIMARY KEY, value INTEGER NOT NULL)',
  "INSERT INTO meta (key, value) VALUES ('store_seq', 0)",
];
