/** The yes is for the list that was shown, and for one restore. */
import { expect, it } from '@jest/globals';

import { parseBackup } from '../../src/domain/backup/format';
import { StoreBusyError } from '../../src/domain/errors';
import { task } from '../adapters/sqlite/fixtures';
import { action } from '../fakes/fakeNative';
import { fileText, id, MADE, NOW, restoreFixture } from './restoreSetup';

const setup = restoreFixture();

it('restores nothing and returns the new list after a task was added', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  await s.put(task({ id: id(4), title: 'Added after the list', createdAt: NOW }));
  const before = await s.state();

  const answer = await s.backup.restore(file, shown);

  expect(answer.kind).toBe('changed');
  if (answer.kind !== 'changed') return;
  expect(answer.plan.remove.map((t) => t.title).sort()).toEqual([
    'Added after the list',
    'Added since',
  ]);
  expect(await s.state()).toEqual(before);
  expect(s.copies.names()).toEqual([]);
  await expect(s.backup.restore(file, answer.plan)).resolves.toEqual({ kind: 'done' });
});

it('asks again after a listed task was renamed', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  await s.put(task({ id: id(2), title: 'Other words', createdAt: MADE + 3_600_000 }));

  await expect(s.backup.restore(file, shown)).resolves.toMatchObject({ kind: 'changed' });
  expect(await s.titles()).toEqual(['Other words', 'Renamed since']);
});

it('asks when a list was empty and no longer is', async () => {
  const s = await setup();
  const { file, shown } = await s.pick(fileText([task()]));
  await s.put(task({ id: id(4), createdAt: NOW }));

  await expect(s.backup.restore(file, shown)).resolves.toMatchObject({ kind: 'changed' });
});

it('copies an edit made while the copy was written, before writing over it', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  let edits = 0;
  const create = s.copies.create.bind(s.copies);
  s.copies.create = async (name) => {
    const made = await create(name);
    if (edits++ === 0) await s.put(task({ id: id(1), title: 'Edited just now' }));
    return made;
  };

  await expect(s.backup.restore(file, shown)).resolves.toEqual({ kind: 'done' });

  const copies = [...s.copies.inner.disk.values()].map((text) => parseBackup(text));
  const words = copies.flatMap((c) => c?.tasks.map((t) => t.title) ?? []);
  expect(words).toContain('Edited just now');
});

it('gives up, changing nothing, while the tasks never hold still', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  let edits = 0;
  const create = s.copies.create.bind(s.copies);
  s.copies.create = async (name) => {
    const made = await create(name);
    await s.put(task({ id: id(1), title: `Edit ${(edits += 1)}` }));
    return made;
  };

  await expect(s.backup.restore(file, shown)).rejects.toThrow(StoreBusyError);
  expect(await s.titles()).toEqual(['Added since', 'Edit 3']);
});

it('restores once for a double tap', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);

  const [a, b] = await Promise.all([s.backup.restore(file, shown), s.backup.restore(file, shown)]);

  expect([a, b]).toEqual([{ kind: 'done' }, { kind: 'done' }]);
  await s.publisher.publishChecked();
  expect(s.copies.names()).toHaveLength(1);
  expect(s.sender.asked).toBe(1);
});

it('leaves the safety copies alone when there is nothing to change', async () => {
  const s = await setup();
  await s.seed();
  const first = await s.pick(s.FILE_TEXT);
  await s.backup.restore(first.file, first.shown);
  const copies = s.copies.names();
  const before = await s.state();
  const again = await s.pick(s.FILE_TEXT);

  await expect(s.backup.restore(again.file, again.shown)).resolves.toEqual({ kind: 'done' });
  expect(s.copies.names()).toEqual(copies);
  expect(await s.state()).toEqual(before);
});

it('copies a tap made on the phone between the list and the yes', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  s.native.pending.push(action({ taskId: id(1) }));

  await s.backup.restore(file, shown);

  const [name] = s.copies.names();
  const copied = parseBackup(s.copies.inner.disk.get(name ?? '') ?? '');
  expect(copied?.tasks.find((t) => t.id === id(1))?.done).toBe(true);
});
