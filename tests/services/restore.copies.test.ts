/** An earlier safety copy goes only after a later restore is saved. */
import { expect, it } from '@jest/globals';

import { parseBackup } from '../../src/domain/backup/format';
import { StoreBusyError } from '../../src/domain/errors';
import { task } from '../adapters/sqlite/fixtures';
import { fileText, id, NOW, restoreFixture, URI } from './restoreSetup';

const setup = restoreFixture();
type Services = Awaited<ReturnType<typeof setup>>;

/** The only copy of the tasks as they were before an earlier restore. */
const EARLIER = `before-restore-${NOW - 60_000}.json`;

async function ready(s: Services) {
  s.copies.inner.disk.set(EARLIER, fileText([task({ title: 'Before the wrong file' })]));
  await s.put(task({ id: id(1), title: 'From the wrong file' }));
  return s.pick(fileText([task({ id: id(1), title: 'Wanted' })]));
}

const held = (s: Services) =>
  s.copies.names().map((name) => {
    const copy = parseBackup(s.copies.inner.disk.get(name) ?? '');
    return copy?.tasks.map((t) => t.title).join() ?? 'half';
  });

/** Changes the tasks while the first copies are written, as a tap drained then would. */
function editDuringCopy(s: Services, times: number) {
  const create = s.copies.create.bind(s.copies);
  let edits = 0;
  s.copies.create = async (name) => {
    const made = await create(name);
    if (edits < times) await s.put(task({ id: id(1), title: `Edit ${(edits += 1)}` }));
    return made;
  };
}

it('keeps the earlier copy when a restore needs two attempts, and only one of its own', async () => {
  const s = await setup();
  const { file, shown } = await ready(s);
  editDuringCopy(s, 1);

  await expect(s.backup.restore(file, shown)).resolves.toEqual({ kind: 'done' });

  expect(held(s)).toEqual(['Before the wrong file', 'Edit 1']);
});

it('keeps the earlier copy while the tasks never hold still', async () => {
  const s = await setup();
  const { file, shown } = await ready(s);
  editDuringCopy(s, 3);

  await expect(s.backup.restore(file, shown)).rejects.toThrow(StoreBusyError);

  expect(held(s)).toEqual(['Before the wrong file']);
});

it('keeps the earlier copy through two restores that fail to save, and the one after', async () => {
  const s = await setup();
  const { file, shown } = await ready(s);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    s.arm(1);
    await expect(s.backup.restore(file, shown)).rejects.toThrow('died');
  }
  expect(held(s)[0]).toBe('Before the wrong file');

  s.arm(0);
  await s.backup.restore(file, shown);

  expect(held(s)).toEqual(['Before the wrong file', 'From the wrong file']);
});

it('keeps every copy when the app dies before the old ones go, until the next restore', async () => {
  const s = await setup();
  s.copies.inner.disk.set('before-restore-1.json', fileText([task({ title: 'Oldest' })]));
  const { file, shown } = await ready(s);
  const files = s.copies.files.bind(s.copies);
  let reach = () => {};
  const reached = new Promise<void>((resolve) => (reach = resolve));
  const dies = () => {
    reach();
    return new Promise<never>(() => {});
  };
  s.copies.files = async () => (await files()).map((f) => ({ ...f, remove: dies }));
  void s.backup.restore(file, shown);
  await reached;

  const next = await setup(s.phone);
  delete (s.copies as { files?: unknown }).files;
  expect(await next.titles()).toEqual(['Wanted']);
  expect(held(next)).toEqual(['Oldest', 'Before the wrong file', 'From the wrong file']);

  next.clock.value = { ...next.clock.value, ms: NOW + 60_000 };
  const again = await next.pick(fileText([task({ id: id(1), title: 'Another' })]));
  await next.backup.restore(again.file, again.shown);
  expect(held(next)).toEqual(['From the wrong file', 'Wanted']);
});

it('reports a saved restore as done when an old copy cannot be removed', async () => {
  const s = await setup();
  s.copies.inner.disk.set('before-restore-1.json', 'half');
  s.copies.inner.stuck.add('before-restore-1.json');
  const { file, shown } = await ready(s);

  await expect(s.backup.restore(file, shown)).resolves.toEqual({ kind: 'done' });
});

it('holds the tasks as last copied in the folder after a second attempt', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  editDuringCopy(s, 1);

  await s.backup.restore(file, shown);

  const [name, ...others] = [...s.folder.disk.keys()];
  expect(others).toEqual([]);
  const copy = parseBackup(s.folder.disk.get(name ?? '') ?? '');
  expect(copy?.tasks.map((t) => t.title)).toContain('Edit 1');
});

it('leaves one folder copy when the second attempt is a minute later', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  editDuringCopy(s, 1);
  const create = s.folder.create.bind(s.folder);
  s.folder.create = async (folder, name) => {
    const made = await create(folder, name);
    s.clock.value = { ...s.clock.value, time: '14:11' as typeof s.clock.value.time };
    return made;
  };

  await s.backup.restore(file, shown);

  expect([...s.folder.disk.keys()]).toEqual(['backlog-2026-12-24-before-restore-1411.json']);
});

it('answers done to a yes repeated after the restore', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  await s.backup.restore(file, shown);

  await expect(s.backup.restore(file, shown)).resolves.toEqual({ kind: 'done' });
});

it('chooses a file through the picker', async () => {
  const s = await setup();
  s.picked.chosen = URI;
  await expect(s.backup.chooseFile()).resolves.toBe(URI);
  s.picked.chosen = null;
  await expect(s.backup.chooseFile()).resolves.toBeNull();
});

it('keeps what the library said, which can hold a path, out of its errors', async () => {
  const s = await setup();
  const { file, shown } = await ready(s);
  s.copies.inner.missing = true;

  const failed = await Promise.all(
    [s.backup.open('content://made-up/none'), s.backup.restore(file, shown)].map((p) =>
      p.catch((error: Error) => error.cause ?? 'no cause'),
    ),
  );

  expect(failed).toEqual(['no cause', 'no cause']);
});

it('syncs once for a double tap: a second sync could fail a restore that works', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  let syncs = 0;
  s.sync.during = async () => {
    syncs += 1;
    if (syncs > 1) throw new Error('offline now');
  };

  const both = [s.backup.restore(file, shown), s.backup.restore(file, shown)];

  await expect(Promise.all(both)).resolves.toEqual([{ kind: 'done' }, { kind: 'done' }]);
});

it('goes on past a copy that cannot be removed', async () => {
  const s = await setup();
  for (const n of [1, 2]) s.copies.inner.disk.set(`before-restore-${n}.json`, 'half');
  s.copies.inner.stuck.add('before-restore-2.json');
  const { file, shown } = await ready(s);
  editDuringCopy(s, 1);
  const stuck = s.copies.create.bind(s.copies);
  s.copies.create = async (name) => {
    const made = await stuck(name);
    s.copies.inner.stuck.add(name);
    return made;
  };

  await expect(s.backup.restore(file, shown)).resolves.toEqual({ kind: 'done' });

  expect(s.copies.names()).not.toContain('before-restore-1.json');
});
