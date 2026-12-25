/** A folder that lists its files late or incompletely, or holds two of one name. */
import { expect, it } from '@jest/globals';

import { days, failed, good, nameOf, ok, setup, TODAY, freshDatabases } from './backupSetup';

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
