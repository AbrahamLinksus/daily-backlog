/** A restore that saves nothing takes its own copy away, so it cannot push out an older one. */
import { expect, it } from '@jest/globals';

import { FilePickerError, StoreBusyError } from '../../src/domain/errors';
import { task } from '../adapters/sqlite/fixtures';
import { fileText, id, NOW, restoreFixture, URI } from './restoreSetup';

const setup = restoreFixture();
type Services = Awaited<ReturnType<typeof setup>>;

const WANTED = fileText([task({ id: id(1), title: 'Wanted' })]);

/** One restore that was saved, as of a wrong file; its copy is the one that must stay. */
async function ready(s: Services) {
  await s.put(task({ id: id(1), title: 'The real tasks' }));
  const wrong = await s.pick(fileText([task({ id: id(1), title: 'From the wrong file' })]));
  await s.backup.restore(wrong.file, wrong.shown);
  const [saved = ''] = s.copies.names();
  later(s);
  return { saved, ...(await s.pick(WANTED)) };
}

const later = (s: Services) => {
  s.clock.value = { ...s.clock.value, ms: s.clock.value.ms + 60_000 };
};

const tick = (s: Services, title = 'Ticked') =>
  s.put(task({ id: id(1), title, done: true, doneOn: s.clock.value.day }));

/** Restores again, then opens the copy of the last restore that was saved before this one. */
async function restoreAndOpen(s: Services, saved: string) {
  later(s);
  const again = await s.pick(WANTED);
  await expect(s.backup.restore(again.file, again.shown)).resolves.toEqual({ kind: 'done' });
  expect(s.copies.names()).toHaveLength(2);
  s.picked.files.set(URI, s.copies.inner.disk.get(saved) ?? '');
  const { file } = await s.backup.open(URI);
  expect(file.tasks.map((t) => t.title)).toEqual(['The real tasks']);
}

/** Runs `change` after each of the first `times` private copies. */
function duringCopy(s: Services, times: number, change: (n: number) => Promise<unknown>) {
  const create = s.copies.create.bind(s.copies);
  let done = 0;
  s.copies.create = async (name) => {
    const made = await create(name);
    if (done < times) await change((done += 1));
    return made;
  };
}

it('after a save that failed and a task ticked since', async () => {
  const s = await setup();
  const { saved, file, shown } = await ready(s);
  s.arm(1);
  await expect(s.backup.restore(file, shown)).rejects.toThrow('died');
  s.arm(0);
  expect(s.copies.names()).toEqual([saved]);
  await tick(s);

  await restoreAndOpen(s, saved);
});

it('after giving up on tasks that would not hold still', async () => {
  const s = await setup();
  const { saved, file, shown } = await ready(s);
  duringCopy(s, 3, (n) => tick(s, `Edit ${n}`));
  await expect(s.backup.restore(file, shown)).rejects.toThrow(StoreBusyError);
  expect(s.copies.names()).toEqual([saved]);

  await restoreAndOpen(s, saved);
});

it('after a task added during the copy made the list change', async () => {
  const s = await setup();
  const { saved, file, shown } = await ready(s);
  duringCopy(s, 1, () => s.put(task({ id: id(7), title: 'Added', createdAt: NOW })));
  const answer = await s.backup.restore(file, shown);
  expect(answer.kind).toBe('changed');
  expect(s.copies.names()).toEqual([saved]);
  await tick(s);

  await restoreAndOpen(s, saved);
});

it('after the taps could not be read for the second attempt', async () => {
  const s = await setup();
  const { saved, file, shown } = await ready(s);
  const read = s.native.readActions.bind(s.native);
  duringCopy(s, 1, async () => {
    await tick(s);
    s.native.readActions = () => Promise.reject(new Error('no bridge'));
  });
  await expect(s.backup.restore(file, shown)).rejects.toThrow('no bridge');
  s.native.readActions = read;

  expect(s.copies.names()).toEqual([saved]);
});

it('after the second copy could not be written, leaving no half file', async () => {
  const s = await setup();
  const { saved, file, shown } = await ready(s);
  duringCopy(s, 1, async () => {
    await tick(s);
    s.copies.inner.half = 'silent';
  });

  await expect(s.backup.restore(file, shown)).rejects.toThrow('safety copy');

  expect(s.copies.names()).toEqual([saved]);
});

it('when a copy left by a dead app holds the same tasks as the new one', async () => {
  const s = await setup();
  const { saved, file } = await ready(s);
  const left = fileText(await s.store.mutate((tx) => tx.all()), {
    ...file.settings,
  });
  s.copies.inner.disk.set(`before-restore-${NOW + 1}.json`, left);

  await restoreAndOpen(s, saved);
});

/** The transaction is carried out, or not, and then answers with an error. */
function throwing(
  s: Services,
  carriedOut: boolean,
  after: () => Promise<unknown> = async () => {},
) {
  const mutate = s.store.mutate.bind(s.store);
  s.store.mutate = async (work) => {
    s.store.mutate = mutate;
    if (carriedOut) await mutate(work);
    await after();
    throw new Error('lost');
  };
}

it('keeps its copy when the transaction threw but was carried out', async () => {
  const s = await setup();
  const { file, shown } = await ready(s);
  throwing(s, true);

  await expect(s.backup.restore(file, shown)).rejects.toThrow('lost');

  expect(await s.titles()).toEqual(['Wanted']);
  expect(s.copies.names()).toHaveLength(2);
});

it('keeps its copy when the store cannot be read after a failed transaction', async () => {
  const s = await setup();
  const { file, shown } = await ready(s);
  const all = s.store.all.bind(s.store);
  throwing(s, false, async () => {
    s.store.all = () => Promise.reject(new Error('unreadable'));
  });

  await expect(s.backup.restore(file, shown)).rejects.toThrow('lost');
  s.store.all = all;

  expect(s.copies.names()).toHaveLength(2);
});

it('answers with its own error when the failed copy cannot be removed', async () => {
  const s = await setup();
  const { file, shown } = await ready(s);
  duringCopy(s, 1, async () => {
    for (const name of s.copies.names()) s.copies.inner.stuck.add(name);
  });
  s.arm(1);

  await expect(s.backup.restore(file, shown)).rejects.toThrow('died');
});

it('removes the half file of a private copy that failed', async () => {
  const s = await setup();
  const { saved, file, shown } = await ready(s);
  s.copies.inner.half = 'throws';

  await expect(s.backup.restore(file, shown)).rejects.toThrow('safety copy');

  expect(s.copies.names()).toEqual([saved]);
});

it('keeps the new folder copy when the earlier one cannot be removed', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  duringCopy(s, 1, async () => {
    await s.put(task({ id: id(1), title: 'Edited' }));
  });
  const create = s.folder.create.bind(s.folder);
  s.folder.create = async (folder, name) => {
    const made = await create(folder, name);
    if (name.endsWith('1410.json')) s.folder.stuck.add(name);
    s.clock.value = { ...s.clock.value, time: '14:11' as typeof s.clock.value.time };
    return made;
  };

  await s.backup.restore(file, shown);

  expect(s.folder.disk.get('backlog-2026-12-24-before-restore-1411.json')).toContain('Edited');
});

it('logs the code of a picker that failed, and passes our error on', async () => {
  const s = await setup();
  const failure = new FilePickerError('ERR_SOMETHING');
  s.picked.pick = () => Promise.reject(failure);

  await expect(s.backup.chooseFile()).rejects.toBe(failure);

  expect(s.logger.lines.map((l) => [l.event, l.data])).toEqual([
    ['restore.pick_failed', { code: 'ERR_SOMETHING' }],
  ]);
});
