/** A restore beside the daily backup. */
import { expect, it } from '@jest/globals';

import { parseBackup } from '../../src/domain/backup/format';
import { SafetyCopyError } from '../../src/domain/errors';
import { BEFORE, RESTORED, restoreFixture } from './restoreSetup';

const setup = restoreFixture();

it('runs one after the other, and neither takes the other file', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);

  await Promise.all([s.backup.runDaily(), s.backup.restore(file, shown)]);
  await s.backup.runDaily();

  const daily = parseBackup(s.folder.disk.get('backlog-2026-12-24.json') ?? '');
  expect(daily?.tasks.map((t) => t.title).sort()).toEqual(BEFORE);
  expect([...s.folder.disk.keys()].sort()).toEqual([
    'backlog-2026-12-24-before-restore-1410.json',
    'backlog-2026-12-24.json',
  ]);
  expect(await s.titles()).toEqual(RESTORED);
});

it('a daily run started during the restore waits, and saves what was restored', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  let daily = Promise.resolve();
  const create = s.copies.create.bind(s.copies);
  s.copies.create = async (name) => {
    daily = s.backup.runDaily();
    return create(name);
  };

  await s.backup.restore(file, shown);
  await daily;

  const saved = parseBackup(s.folder.disk.get('backlog-2026-12-24.json') ?? '');
  expect(saved?.tasks.map((t) => t.title).sort()).toEqual(RESTORED);
});

it('a restore that failed does not stop the next daily run', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  s.copies.inner.missing = true;

  await expect(s.backup.restore(file, shown)).rejects.toThrow(SafetyCopyError);
  await s.backup.runDaily();

  expect(s.folder.disk.has('backlog-2026-12-24.json')).toBe(true);
});
