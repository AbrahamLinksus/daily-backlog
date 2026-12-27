/** A phone whose old database, the first one, answers in different ways while another is chosen. */

import { dayOf } from '../../../src/domain/dates';
import type { NotionApi } from '../../../src/ports/notion';
import { TASK_ID } from '../../fakes/fakeNative';
import { BACKLOG, connected, OTHER } from './connectSetup';
import { addTask } from './pushSetup';
import type { Synced } from './syncSetup';

/** The old database is deleted: every key gets 404 for it. */
export function lose(s: Synced) {
  s.notion.sources.delete(BACKLOG.id);
}

export async function change(s: Synced, keepAll = false) {
  await s.sync.connect('test-key');
  return s.sync.choose(OTHER, { keepAll });
}

export const caught = (work: Promise<unknown>) =>
  work.then(
    () => {
      throw new Error('did not fail');
    },
    (error: unknown) => error,
  );

/** What the old database answers: to the stored key, and to the new one, which cannot see it. */
export function answers(s: Synced, stored: () => Error, chosen: () => Error) {
  const read = s.notion.queryRange.bind(s.notion);
  const newKey = Object.create(s.notion) as NotionApi;
  newKey.queryRange = async (ds, ...rest) => {
    if (ds === BACKLOG.id) throw chosen();
    return read(ds, ...rest);
  };
  s.notion.queryRange = async (ds, ...rest) => {
    if (ds === BACKLOG.id) throw stored();
    return read(ds, ...rest);
  };
  s.deps.notionFor = () => newKey;
}

/** A done task, past the 30 days. */
export const longDone = (s: Synced, id: string) =>
  s.store.mutate(async (tx) => {
    const held = await tx.get(id);
    if (held) await tx.put({ ...held, done: true, doneOn: dayOf(2026, 1, 1) });
  });

/** Every task that has to arrive in the new database. */
export const KEPT = ['Added', 'Chat', 'Edited, new', 'Old done', 'Old done, edited', 'Plain'];

/** Synced tasks of every kind, then changes that wait. */
export async function waiting() {
  const { s, tasks } = await connected('Plain', 'Old done', 'Edited', 'Deleted', 'Old edit');
  const [, oldDone, edited, deleted, oldEdit] = tasks.map((one) => one.id);
  await s.pulled({ title: 'Chat', source: 'Chat', plainLabels: true, doneLabel: 'Pun' });
  s.later(2 * 60_000);
  await longDone(s, oldDone ?? '');
  await s.edit(edited ?? '', { title: 'Edited, new' });
  await s.edit(deleted ?? '', {}, { op: 'trash' });
  await s.edit(oldEdit ?? '', {
    title: 'Old done, edited',
    done: true,
    doneOn: dayOf(2026, 1, 1),
  });
  await addTask(s, { title: 'Added' }, TASK_ID);
  return s;
}
