/** An answer is taken only for the number the owner was asked about (D-88). */
import { describe, expect, it } from '@jest/globals';

import type { StoredTask } from '../../../src/ports/store';
import { readPending } from '../../../src/services/sync/pending';
import { SyncService } from '../../../src/services/sync/syncService';
import { syncFixture } from './syncSetup';

const setup = syncFixture();

/** Three tasks, and then Notion returns none of them. */
async function asking() {
  const s = await setup();
  const rows: StoredTask[] = [];
  for (const title of ['One', 'Two', 'Three']) rows.push(await s.pulled({ title }));
  const trash = (n: number, inTrash = true) => {
    const row = s.notion.rows.get(rows[n]?.notionPageId ?? '');
    if (row) row.inTrash = inTrash;
  };
  [0, 1, 2].forEach((n) => trash(n));
  await s.sync.syncNow('manual');
  const asked = async () => (await readPending(s.store, s.clock)).asked;
  return { s, rows, trash, asked };
}

const untouched = async ({ s }: Awaited<ReturnType<typeof asking>>) => {
  const marks = await s.store.mutate(async (tx) => [
    await tx.sync.mark('asked_empty'),
    await tx.sync.mark('kept_empty'),
    await tx.sync.mark('lease'),
  ]);
  return { titles: await s.titles(), state: await s.state(), marks };
};

describe('the number the owner saw', () => {
  it.each([true, false])('is answered as before (remove: %s)', async (remove) => {
    const { s, asked } = await asking();

    await expect(s.sync.answerEmpty(remove, 3)).resolves.toBe('done');
    expect(await s.titles()).toHaveLength(remove ? 0 : 3);
    expect(await asked()).toBeNull();
  });

  it.each([true, false])('changes nothing once the count has shrunk (%s)', async (remove) => {
    const asking_ = await asking();
    const { s, trash } = asking_;
    trash(0, false);
    await s.sync.syncNow('open');
    const before = await untouched(asking_);
    const calls = s.notion.calls.length;

    await expect(s.sync.answerEmpty(remove, 3)).resolves.toBe('changed');
    expect(await untouched(asking_)).toEqual(before);
    expect(before.state).toEqual({ kind: 'ask_empty', count: 2 });
    expect(s.notion.calls).toHaveLength(calls);
  });

  it.each([true, false])('changes nothing once the count has grown (%s)', async (remove) => {
    const asking_ = await asking();
    const { s, trash } = asking_;
    trash(0, false);
    await s.sync.syncNow('open');
    trash(0);
    await s.sync.syncNow('manual');
    const before = await untouched(asking_);

    await expect(s.sync.answerEmpty(remove, 2)).resolves.toBe('changed');
    expect(await untouched(asking_)).toEqual(before);
    expect(before.state).toEqual({ kind: 'ask_empty', count: 3 });
  });
});

describe('a question that is no longer the same', () => {
  it.each([true, false])('is gone, so nothing is removed or kept (%s)', async (remove) => {
    const asking_ = await asking();
    const { s, trash } = asking_;
    [0, 1, 2].forEach((n) => trash(n, false));
    await s.sync.syncNow('manual');
    const before = await untouched(asking_);

    await expect(s.sync.answerEmpty(remove, 3)).resolves.toBe('changed');
    expect(await untouched(asking_)).toEqual(before);
    expect(before.marks).toEqual([null, null, null]);
  });

  it('a sync that runs meanwhile is waited for', async () => {
    const { s, trash } = await asking();
    trash(0, false);

    const running = s.sync.syncNow('manual');
    const answer = s.sync.answerEmpty(true, 3);
    await running;

    await expect(answer).resolves.toBe('changed');
    expect(await s.titles()).toEqual(['One', 'Three', 'Two']);
  });
});

describe('a question whose number is read on the phone', () => {
  it('after a restart the stored number counts', async () => {
    const { s } = await asking();
    const restarted = new SyncService(s.deps);
    const calls = s.notion.calls.length;

    await expect(restarted.answerEmpty(true, 2)).resolves.toBe('changed');
    expect(s.notion.calls).toHaveLength(calls);
    // Asked again first: nothing is done yet.
    await expect(restarted.answerEmpty(true, 3)).resolves.toBe('changed');
    await expect(restarted.answerEmpty(true, 3)).resolves.toBe('done');
  });
});

describe('a question behind another state', () => {
  it('is counted on the phone while another state stands in its place', async () => {
    const asking_ = await asking();
    const { s, rows, asked } = asking_;
    s.notion.fail('offline');
    await s.sync.syncNow('manual');
    await s.actions.remove(rows[0]?.id ?? '');
    const before = await untouched(asking_);

    expect(await asked()).toBe(2);
    await expect(s.sync.answerEmpty(true, 3)).resolves.toBe('changed');
    expect(await untouched(asking_)).toEqual(before);
    expect(before.state.kind).toBe('offline');
  });

  it('that changes while Notion is read again removes nothing', async () => {
    const { s, rows } = await asking();
    s.notion.fail('offline');
    await s.sync.syncNow('manual');
    const read = s.notion.queryRange.bind(s.notion);
    s.notion.queryRange = async (ds, since) => {
      await s.actions.remove(rows[0]?.id ?? '');
      return read(ds, since);
    };

    await expect(s.sync.answerEmpty(true, 3)).resolves.toBe('changed');
    expect(await s.titles()).toEqual(['Three', 'Two']);
    expect((await s.state()).kind).toBe('offline');
  });

  it('is not answered once Notion is disconnected', async () => {
    const { s } = await asking();
    await s.sync.disconnect();
    expect((await s.sync.pending()).asked).toBeNull();

    await expect(s.sync.answerEmpty(true, 3)).resolves.toBe('changed');
    expect(await s.titles()).toHaveLength(3);
  });
});
