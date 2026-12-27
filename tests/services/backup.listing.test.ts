/** A folder that lists its files late or incompletely, or holds two of one name. */
import { expect, it } from '@jest/globals';

import { FakeFolder } from '../fakes/fakeFolder';

import {
  backupOf,
  days,
  failed,
  freshDatabases,
  good,
  nameOf,
  ok,
  setup,
  TODAY,
} from './backupSetup';

freshDatabases();

it('removes nothing after an incomplete listing, and still saves today', async () => {
  const { backup, folder, older, last, logger } = await setup();
  older(10, 11, 12, 13, 14, 15, 16, 17);
  folder.partial = new Set();

  await backup.runDaily();

  expect(folder.changes).toEqual([`write ${TODAY}`]);
  expect(await last()).toEqual(ok);
  expect(logger.lines.map((line) => line.event)).toEqual(['backup.listing.partial']);
});

it('removes the old files once the listing is complete', async () => {
  const { backup, folder, older } = await setup();
  older(10, 11, 12, 13, 14, 15, 16, 17);
  folder.partial = new Set();
  await backup.runDaily();
  folder.partial = null;

  await backup.runDaily();

  expect(days(folder)).toEqual([12, 13, 14, 15, 16, 17, 24].map(nameOf));
});

it('makes no second file while the folder does not yet list the one it saved', async () => {
  const { backup, folder, last } = await setup();
  await backup.runDaily();
  folder.partial = new Set([TODAY]);

  await backup.runDaily();

  expect(folder.changes).toEqual([`write ${TODAY}`]);
  expect(await last()).toEqual(ok);
});

it('records a failure when a hidden file of today takes the name', async () => {
  const { backup, folder, last } = await setup();
  folder.disk.set(TODAY, good(24));
  folder.partial = new Set([TODAY]);

  await backup.runDaily();

  expect(folder.changes).toEqual([]);
  expect(await last()).toEqual(failed);
});

it('counts two files of one day as one of the 7', async () => {
  const { backup, folder, older } = await setup();
  older(10, 11, 12, 13, 14, 15, 16, 17);
  const listed = folder.files.bind(folder);
  folder.files = async () => {
    const listing = await listed();
    const twice = listing.files.filter((file) => file.name === nameOf(17));
    return { ...listing, files: [...listing.files, ...twice, ...twice] };
  };

  await backup.runDaily();

  expect(days(folder)).toEqual([12, 13, 14, 15, 16, 17, 24].map(nameOf));
});

it('reads the old files once a day when a broken one keeps more than 7 listed', async () => {
  const { backup, folder, store, older } = await setup();
  older(10, 11, 12, 13, 14, 15, 16);
  folder.disk.set(nameOf(17), 'half');
  await backup.runDaily();
  const seq = await store.storeSeq();
  const reads = folder.reads;

  await backup.runDaily();
  await backup.runDaily();

  expect(await store.storeSeq()).toBe(seq);
  // Today's file only, once a run.
  expect(folder.reads).toBe(reads + 2);
});

it('does not save the same result again after the app was closed', async () => {
  const { backup, folder, store, clock, logger, older } = await setup();
  older(10, 11, 12, 13, 14, 15, 16);
  folder.disk.set(nameOf(17), 'half');
  await backup.runDaily();
  const seq = await store.storeSeq();

  await backupOf({ store, folder, clock, logger }).runDaily();

  expect(await store.storeSeq()).toBe(seq);
});

it('makes no second file when a listing marked complete does not show the saved one', async () => {
  const { backup, folder, last } = await setup();
  await backup.runDaily();
  const listed = folder.files.bind(folder);
  folder.files = async () => ({ ...(await listed()), files: [] });

  await backup.runDaily();

  expect(folder.changes).toEqual([`write ${TODAY}`]);
  expect(await last()).toEqual(ok);
});

it('saves again a file of today that was deleted', async () => {
  const { backup, folder, last } = await setup();
  await backup.runDaily();
  folder.disk.delete(TODAY);

  await backup.runDaily();

  expect(folder.changes).toEqual([`write ${TODAY}`, `write ${TODAY}`]);
  expect(await last()).toEqual(ok);
});

it('looks again for old files after another folder is chosen', async () => {
  const { backup, folder, older } = await setup();
  await backup.runDaily();
  await backup.chooseFolder();
  older(10, 11, 12, 13, 14, 15, 16, 17);

  await backup.runDaily();

  expect(days(folder)).toEqual([12, 13, 14, 15, 16, 17, 24].map(nameOf));
});

it('writes into another folder, although the file left in the old one still reads', async () => {
  const { folder, store, clock, logger, last } = await setup();
  const other = new FakeFolder();
  other.picked = 'content://made-up/tree/Other';
  const at = (uri: string) => (uri === other.picked ? other : folder);
  const backup = backupOf({
    ...{ store, clock, logger },
    folder: {
      pick: () => other.pick(),
      files: (uri) => at(uri).files(),
      create: (uri, name) => at(uri).create(uri, name),
    },
  });
  await backup.runDaily();

  await backup.chooseFolder();
  await backup.runDaily();

  expect(days(other)).toEqual([TODAY]);
  expect(await last()).toEqual(ok);
});
