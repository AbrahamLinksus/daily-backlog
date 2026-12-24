/** A second process changes the file and is killed, as when Android stops the app. */
import { describe, expect, it } from '@jest/globals';
import { spawnSync } from 'node:child_process';

import { DRIVERS, task, useSandbox } from './fixtures';

const CHANGE = `
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(process.argv[1]);
  db.exec('PRAGMA busy_timeout=5000');
  db.exec('BEGIN IMMEDIATE');
  db.exec("UPDATE tasks SET title = 'From the other process'");
  db.exec("INSERT INTO applied_actions (id, at) VALUES ('00000000-action', 1)");
  db.exec("UPDATE meta SET value = value + 1 WHERE key = 'store_seq'");
  if (process.argv[2] === 'commit') db.exec('COMMIT');
  process.stdout.write('changed');
  process.kill(process.pid, 'SIGKILL');
`;

const crash = (path: string, mode: 'commit' | 'open'): string =>
  spawnSync(process.execPath, ['-e', CHANGE, path, mode], { encoding: 'utf8' }).stdout;

describe.each(DRIVERS)('TaskStore after a crash on %s', (_name, open) => {
  const box = useSandbox(open);

  const reopenedAfter = async (mode: 'commit' | 'open') => {
    const before = await box().store();
    await before.mutate((tx) => tx.put(task()));
    const reached = crash(box().path, mode);
    const store = await box().store();
    const title = (await store.all())[0]?.title;
    const seq = await store.storeSeq();
    const actionIsNew = await store.mutate((tx) => tx.markActionApplied('00000000-action'));
    return [reached, title, seq, actionIsNew];
  };

  it('open when the process died before commit has none of its changes', async () => {
    expect(await reopenedAfter('open')).toEqual(['changed', task().title, 1, true]);
  });

  it('open when the process died after commit has all of its changes', async () => {
    expect(await reopenedAfter('commit')).toEqual(['changed', 'From the other process', 2, false]);
  });
});
