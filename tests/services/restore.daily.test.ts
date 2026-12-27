/** A restore beside the daily backup. */
import { expect, it } from '@jest/globals';

import { parseBackup } from '../../src/domain/backup/format';
import { SafetyCopyError } from '../../src/domain/errors';
import { good, nameOf } from './backupSetup';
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

const TODAY = 'backlog-2026-12-24.json';

it('after a restore, the remembered file of today is not counted once it is gone', async () => {
  const s = await setup();
  await s.seed();
  await s.backup.runDaily();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  await s.backup.restore(file, shown);
  s.folder.disk.delete(TODAY);

  await s.backup.runDaily();

  const saved = parseBackup(s.folder.disk.get(TODAY) ?? '');
  expect(saved?.tasks.map((t) => t.title).sort()).toEqual(RESTORED);
});

it('the clean-up never touches the file a restore left in the folder', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  await s.backup.restore(file, shown);
  const copy = 'backlog-2026-12-24-before-restore-1410.json';
  const earlier = 'backlog-2026-12-01-before-restore-0900.json';
  s.folder.disk.set(earlier, good(1));
  [10, 11, 12, 13, 14, 15, 16, 17].forEach((d) => s.folder.disk.set(nameOf(d), good(d)));

  await s.backup.runDaily();

  expect([...s.folder.disk.keys()].sort()).toEqual(
    [earlier, ...[12, 13, 14, 15, 16, 17].map(nameOf), copy, TODAY].sort(),
  );
});
