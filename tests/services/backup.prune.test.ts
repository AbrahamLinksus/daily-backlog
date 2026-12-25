import { expect, it } from '@jest/globals';

import { parseBackup } from '../../src/domain/backup/format';
import { dayOf } from '../../src/domain/dates';
import { days, failed, good, nameOf, ok, setup, TODAY, freshDatabases } from './backupSetup';

freshDatabases();

it('keeps the newest 7 and no other file', async () => {
  const { backup, folder, older } = await setup();
  older(10, 11, 12, 13, 14, 15, 16, 17);

  await backup.runDaily();

  expect(days(folder)).toEqual([12, 13, 14, 15, 16, 17, 24].map(nameOf));
  expect(folder.changes.slice(1)).toEqual([`remove ${nameOf(11)}`, `remove ${nameOf(10)}`]);
});

it('never removes a file with another name, or one dated after today', async () => {
  const { backup, folder, older } = await setup();
  const others = [
    'backlog-2020-01-01 (1).json',
    'backlog-2020-01-01.json.bak',
    'backlog-2020-02-30.json',
    'backlog-2020-01-01-before-restore-0900.json',
    'notes.txt',
    'backlog-2027-01-01.json',
  ];
  others.forEach((name) => folder.files.set(name, 'x'));
  older(10, 11, 12, 13, 14, 15, 16, 17);

  await backup.runDaily();

  expect(days(folder)).toEqual(expect.arrayContaining(others));
  expect(folder.files.size).toBe(others.length + 7);
});

it('does not count a broken file among the 7', async () => {
  const { backup, folder, older } = await setup();
  older(10, 11, 12, 13, 14, 15, 16);
  [20, 21, 22].forEach((d) => folder.files.set(nameOf(d), good(d).slice(0, 20)));
  folder.files.set(nameOf(9), 'half');

  await backup.runDaily();

  expect(days(folder)).toEqual([11, 12, 13, 14, 15, 16, 20, 21, 22, 24].map(nameOf));
});

it('keeps a file it cannot read and does not count it', async () => {
  const { backup, folder, older, last } = await setup();
  older(10, 11, 12, 13, 14, 15, 16);
  folder.unreadable.add(nameOf(16));

  await backup.runDaily();

  expect(folder.files.size).toBe(8);
  expect(await last()).toEqual(ok);
});

it.each(['throws', 'silent'] as const)(
  'removes nothing after a half write that %s, and tries again',
  async (half) => {
    const { backup, folder, older, last } = await setup();
    older(10, 11, 12, 13, 14, 15, 16, 17);
    folder.half = half;

    await backup.runDaily();

    expect(folder.changes).toEqual([`write ${TODAY}`]);
    expect(await last()).toEqual(failed);

    folder.half = null;
    await backup.runDaily();

    expect(parseBackup(folder.files.get(TODAY) ?? '')).not.toBeNull();
    expect(days(folder)).toEqual([12, 13, 14, 15, 16, 17, 24].map(nameOf));
    expect(await last()).toEqual(ok);
  },
);

it('removes no good backup for half files of earlier days', async () => {
  const { backup, folder, clock, older } = await setup();
  older(10, 11, 12, 13, 14, 15, 16);
  folder.half = 'throws';
  for (const date of [17, 18, 19, 20, 21, 22, 23]) {
    clock.value = { ...clock.value, day: dayOf(2026, 12, date) };
    await backup.runDaily();
  }
  folder.half = null;
  clock.value = { ...clock.value, day: dayOf(2026, 12, 24) };

  await backup.runDaily();

  expect(days(folder)).toEqual(expect.arrayContaining([11, 12, 13, 14, 15, 16].map(nameOf)));
  expect(folder.files.has(nameOf(10))).toBe(false);
});

it('records a failed removal and removes it on the next run', async () => {
  const { backup, folder, older, last } = await setup();
  older(10, 11, 12, 13, 14, 15, 16);
  folder.stuck.add(nameOf(10));

  await backup.runDaily();
  expect(await last()).toEqual(failed);
  folder.stuck.clear();
  await backup.runDaily();

  expect(folder.files.has(nameOf(10))).toBe(false);
  expect(folder.changes).toEqual([`write ${TODAY}`, `remove ${nameOf(10)}`]);
  expect(await last()).toEqual(ok);
});
