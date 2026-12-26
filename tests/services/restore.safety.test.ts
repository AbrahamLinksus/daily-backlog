/** The safety copy, and nothing written over without one. */
import { expect, it } from '@jest/globals';

import { buildBackup, parseBackup } from '../../src/domain/backup/format';
import { clockOf, dayOf } from '../../src/domain/dates';
import { SafetyCopyError } from '../../src/domain/errors';
import { task } from '../adapters/sqlite/fixtures';
import { BEFORE, fileText, id, MADE, NOW, SETTINGS, restoreFixture } from './restoreSetup';

const setup = restoreFixture();

const beforeText = async (s: Awaited<ReturnType<typeof setup>>) => {
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  return () => s.backup.restore(file, shown);
};
const titlesIn = (text = '') =>
  parseBackup(text)
    ?.tasks.map((t) => t.title)
    .sort();

it('holds the tasks and settings as they were, in both places', async () => {
  const s = await setup();
  const restore = await beforeText(s);

  await restore();

  const [name] = s.copies.names();
  expect(titlesIn(s.copies.inner.disk.get(name ?? ''))).toEqual(BEFORE);
  const inFolder = 'backlog-2026-12-24-before-restore-1410.json';
  expect(titlesIn(s.folder.disk.get(inFolder))).toEqual(BEFORE);
  expect(parseBackup(s.folder.disk.get(inFolder) ?? '')?.settings.morning).toBe('08:00');
});

it('holds a done task older than the daily files would, if the restore removes it', async () => {
  const s = await setup();
  const done = task({ id: id(6), done: true, doneOn: dayOf(2026, 11, 1), title: 'Long done' });
  await s.put({ ...done, createdAt: MADE + 60_000 });
  const old = buildBackup([], SETTINGS, {
    ms: MADE,
    day: dayOf(2026, 11, 2),
    time: clockOf(9, 0),
  });
  const { file, shown } = await s.pick(JSON.stringify(old));

  await s.backup.restore(file, shown);

  expect(await s.titles()).toEqual([]);
  expect(titlesIn(s.copies.inner.disk.values().next().value)).toEqual(['Long done']);
});

it.each(['throws', 'silent'] as const)(
  'stops the restore when the private copy is half written (%s)',
  async (half) => {
    const s = await setup();
    const restore = await beforeText(s);
    s.copies.inner.half = half;
    const before = await s.state();

    await expect(restore()).rejects.toThrow(SafetyCopyError);
    expect(await s.state()).toEqual(before);
  },
);

it('stops the restore when the private folder cannot be reached', async () => {
  const s = await setup();
  const restore = await beforeText(s);
  s.copies.inner.missing = true;
  const before = await s.state();

  await expect(restore()).rejects.toThrow(SafetyCopyError);
  expect(await s.state()).toEqual(before);
  expect(s.native.published).toEqual([]);
});

it('stops the restore when a task would not read back', async () => {
  const s = await setup();
  const restore = await beforeText(s);
  await s.put(task({ id: '', createdAt: 1 }));

  await expect(restore()).rejects.toThrow(SafetyCopyError);
});

it.each(['missing', 'half'] as const)(
  'goes on when only the backup folder fails (%s), leaving no half file',
  async (fault) => {
    const s = await setup();
    const restore = await beforeText(s);
    if (fault === 'missing') s.folder.missing = true;
    else s.folder.half = 'silent';

    await expect(restore()).resolves.toEqual({ kind: 'done' });
    expect([...s.folder.disk.keys()]).toEqual([]);
    expect(s.logger.lines.map((l) => l.event)).toContain('restore.folder_copy_failed');
  },
);

it('keeps the newest 2 whole private copies', async () => {
  const s = await setup();
  s.copies.inner.disk.set(`before-restore-${NOW + 3_600_000}.json`, 'half');
  const restore = async (title: string) => {
    const { file, shown } = await s.pick(fileText([task({ title })]));
    s.clock.value = { ...s.clock.value, ms: s.clock.value.ms + 60_000 };
    await s.backup.restore(file, shown);
  };

  await restore('One');
  await restore('Two');
  await restore('Three');

  const kept = s.copies.names().map((name) => titlesIn(s.copies.inner.disk.get(name)));
  expect(kept).toEqual([['One'], ['Two']]);
});

it('never writes over an earlier copy made at the same moment', async () => {
  const s = await setup();
  for (const title of ['One', 'Two']) {
    const { file, shown } = await s.pick(fileText([task({ title })]));
    await s.backup.restore(file, shown);
  }

  expect(s.copies.names()).toHaveLength(2);
});

it('keeps the new copy when the clock was set back', async () => {
  const s = await setup();
  const restore = await beforeText(s);
  const later = [`before-restore-${NOW + 9000}.json`, `before-restore-${NOW + 8000}.json`];
  later.forEach((name) => s.copies.inner.disk.set(name, fileText([task()])));

  await restore();

  expect(s.copies.names()).toEqual([`before-restore-${NOW}.json`, later[0]]);
});
