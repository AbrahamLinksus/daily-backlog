import { expect, it } from '@jest/globals';

import { parseBackup } from '../../src/domain/backup/format';
import { Backup } from '../../src/services/backup';
import { task } from '../adapters/sqlite/fixtures';
import { FOLDER } from '../fakes/fakeFolder';
import { connect, days, failed, good, ok, setup, TODAY, freshDatabases } from './backupSetup';

freshDatabases();

it('writes a dated file with the tasks and records it', async () => {
  const { backup, folder, last } = await setup();

  await backup.runDaily();

  expect(days(folder)).toEqual([TODAY]);
  expect(parseBackup(folder.files.get(TODAY) ?? '')?.tasks[0]?.title).toBe('Water the plants');
  expect(await last()).toEqual(ok);
});

it('writes nothing on a second run that day', async () => {
  const { backup, folder, store } = await setup();
  await backup.runDaily();
  const seq = await store.storeSeq();

  await backup.runDaily();

  expect(folder.changes).toEqual([`write ${TODAY}`]);
  expect(await store.storeSeq()).toBe(seq);
});

it('writes once when two runs start together', async () => {
  const { backup, folder } = await setup();

  await Promise.all([backup.runDaily(), backup.runDaily()]);

  expect(folder.changes).toEqual([`write ${TODAY}`]);
});

it('does nothing without a folder', async () => {
  const { backup, folder, last } = await setup(false);

  await backup.runDaily();

  expect(folder.changes).toEqual([]);
  expect(await last()).toBeNull();
});

it('fails, rather than leave a task out, when the file would not read back', async () => {
  const { backup, folder, store, older, last } = await setup();
  older(10, 11, 12, 13, 14, 15, 16, 17);
  await store.mutate((tx) => tx.put(task({ id: '' })));

  await backup.runDaily();

  expect(folder.changes).toEqual([]);
  expect(await last()).toEqual(failed);
});

it('records a missing folder and removes nothing', async () => {
  const { backup, folder, older, last, logger } = await setup();
  older(10, 11, 12, 13, 14, 15, 16, 17);
  folder.missing = true;

  await backup.runDaily();

  expect(folder.changes).toEqual([]);
  expect(await last()).toEqual(failed);
  expect(logger.lines).toEqual([{ at: 1, event: 'backup.failed', data: { code: 'Error' } }]);
});

it('does not overwrite a file of today that it cannot read', async () => {
  const { backup, folder, last } = await setup();
  folder.files.set(TODAY, good(24));
  folder.unreadable.add(TODAY);

  await backup.runDaily();

  expect(folder.changes).toEqual([]);
  expect(await last()).toEqual(failed);
});

it('never rejects, even when the store fails', async () => {
  const { folder, clock, logger } = await setup();
  const busy = () => Promise.reject(new Error('busy'));
  const store = {
    setting: busy,
    all: busy,
    mutate: busy,
    storeSeq: busy,
    subscribe: () => () => {},
  };

  await new Backup({ store, folder, clock, logger }).runDaily();

  expect(logger.lines.map((l) => l.event)).toEqual(['backup.failed']);
});

it('saves the folder and forgets the result of the old one', async () => {
  const { backup, folder, store, last } = await setup();
  await backup.runDaily();
  folder.picked = 'content://made-up/tree/Other';

  await backup.chooseFolder();

  expect(await store.setting('backupFolderUri')).toBe('content://made-up/tree/Other');
  expect(await last()).toBeNull();
});

it('changes nothing when the picker is closed', async () => {
  const { backup, folder, store, last } = await setup();
  await backup.runDaily();
  folder.picked = null;

  await backup.chooseFolder();

  expect(await store.setting('backupFolderUri')).toBe(FOLDER);
  expect(await last()).toEqual(ok);
});

const PAGE = '00000000-0000-4000-8000-0000000000aa';
const DATABASE = '00000000-1111-4000-8000-0000000000bb';
const PACK = '00000000-2222-4000-8000-0000000000cc';
const SECRETS = [
  ...['test-key', DATABASE, 'Backlog database', PACK, 'Made pack', 'face-1.png'],
  ...['still-1.png', 'ring-1.mp3', 'hash-of-ring', 'data:', FOLDER, 'content:'],
];

it('runDaily writes no key, database id, folder, picture or sound', async () => {
  const { backup, folder, store } = await setup();
  await store.mutate(async (tx) => {
    await tx.put(task({ notionPageId: PAGE }));
    await tx.setSetting('dataSourceId', DATABASE);
    await tx.setSetting('databaseName', 'Backlog database');
    await tx.setSetting('selectedPackId', PACK);
  });
  const driver = await connect();
  await driver.write(async (tx) => {
    await tx.run('INSERT INTO packs VALUES (?, ?, ?)', [PACK, 'Made pack', 'made']);
    await tx.run('INSERT INTO pack_pictures VALUES (?, ?, ?, ?, 0, 1, 1, 0)', [
      ...[PACK, 'started', 'face-1.png', 'still-1.png'],
    ]);
    await tx.run('INSERT INTO pack_sounds VALUES (?, ?, ?, ?, ?, 1, 1)', [
      ...[PACK, 'started', 'ring-1.mp3', 'hash-of-ring', 'mp3'],
    ]);
    await tx.run('INSERT INTO settings (key, value_json) VALUES (?, ?)', [
      ...['notionKey', '"test-key"'],
    ]);
  });

  await backup.runDaily();

  const text = folder.files.get(TODAY) ?? '';
  expect(text).toContain('Water the plants');
  SECRETS.forEach((secret) => expect(text).not.toContain(secret));
});
