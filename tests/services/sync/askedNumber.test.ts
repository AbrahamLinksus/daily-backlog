/** The number of the open question is that of the tasks it is about (D-88). */
import { describe, expect, it } from '@jest/globals';

import type { StoredTask } from '../../../src/ports/store';
import { SyncService } from '../../../src/services/sync/syncService';
import { syncFixture } from './syncSetup';

const setup = syncFixture();

async function three() {
  const s = await setup();
  const rows: StoredTask[] = [];
  for (const title of ['One', 'Two', 'Three']) rows.push(await s.pulled({ title }));
  const trash = (n: number, inTrash = true) => {
    const row = s.notion.rows.get(rows[n]?.notionPageId ?? '');
    if (row) row.inTrash = inTrash;
  };
  const offline = async () => {
    s.notion.fail('offline');
    await s.sync.syncNow('open');
  };
  const restarted = () => new SyncService(s.deps);
  return { s, rows, trash, offline, restarted };
}

/** All three gone, then one back: the question is about two. */
async function twoOfThree() {
  const made = await three();
  [0, 1, 2].forEach((n) => made.trash(n));
  await made.s.sync.syncNow('manual');
  made.trash(0, false);
  await made.s.sync.syncNow('open');
  return made;
}

/** Kept, and then Sync now misses only one of them. */
async function oneAfterKeep() {
  const made = await three();
  [0, 1, 2].forEach((n) => made.trash(n));
  await made.s.sync.syncNow('manual');
  await made.s.sync.answerEmpty(false, 3);
  [1, 2].forEach((n) => made.trash(n, false));
  await made.s.sync.syncNow('manual');
  return made;
}

describe.each([
  ['one of three is back', twoOfThree, 2],
  ['Keep and Sync now miss one', oneAfterKeep, 1],
])('a question about some tasks, when %s', (_name, make, count) => {
  it('keeps its number while offline', async () => {
    const { s, offline } = await make();
    const online = (await s.sync.pending()).asked;
    await offline();

    expect([online, (await s.sync.pending()).asked]).toEqual([count, count]);
    expect((await s.state()).kind).toBe('offline');
  });

  it('keeps its number after a restart, and is answered with it', async () => {
    const { s, offline, restarted } = await make();
    await offline();
    const later = restarted();

    expect((await later.pending()).asked).toBe(count);
    await expect(later.answerEmpty(false, 3)).resolves.toBe('changed');
    await expect(later.answerEmpty(false, count)).resolves.toBe('done');
    expect(await s.titles()).toHaveLength(3);
  });

  it('refuses the number of all linked tasks while offline', async () => {
    const { s, offline } = await make();
    await offline();

    await expect(s.sync.answerEmpty(true, 3)).resolves.toBe('changed');
    expect(await s.titles()).toHaveLength(3);
  });
});

it('counts one less once a task it is about is deleted on the phone', async () => {
  const { s, rows, offline } = await twoOfThree();
  await offline();
  await s.actions.remove(rows[1]?.id ?? '');

  expect((await s.sync.pending()).asked).toBe(1);
});

describe('an answer that does nothing', () => {
  it.each(['offline', 'timeout'] as const)('says changed when the read ends in %s', async (how) => {
    const { s } = await twoOfThree();
    s.notion.fail(how, how, how, how);

    await expect(s.sync.answerEmpty(true, 2)).resolves.toBe('changed');
    expect((await s.sync.pending()).asked).toBe(2);
  });

  it('says changed after a read that is not complete', async () => {
    const { s } = await twoOfThree();
    s.notion.incomplete = true;

    await expect(s.sync.answerEmpty(true, 2)).resolves.toBe('changed');
    expect(await s.titles()).toHaveLength(3);
  });

  it.each([true, false])('says changed while another sync holds the lease (%s)', async (remove) => {
    const { s } = await twoOfThree();
    await s.store.mutate((tx) => tx.sync.setMark('lease', s.clock.now().ms + 1000));

    await expect(s.sync.answerEmpty(remove, 2)).resolves.toBe('changed');
    expect((await s.sync.pending()).asked).toBe(2);
  });
});
