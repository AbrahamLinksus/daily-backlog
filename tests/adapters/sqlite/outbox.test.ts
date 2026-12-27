/** One row per task, in the order the changes began (LLD §3.5). */
import { describe, expect, it } from '@jest/globals';

import { StoreDataError } from '../../../src/domain/errors';
import type { OutboxEntry, OutboxState, TaskStore } from '../../../src/ports/store';
import { DRIVERS, task, useSandbox } from './fixtures';

const A = '00000000-0000-4000-8000-000000000001';
const B = '00000000-0000-4000-8000-000000000002';
const PAGE = '00000000-0000-4000-8000-0000000000aa';

const queue = (store: TaskStore) => store.mutate((tx) => tx.outbox.all());

const add = (store: TaskStore, id: string, at = 10, notionPageId: string | null = null) =>
  store.mutate(async (tx) => {
    await tx.put(task({ id, notionPageId }));
    await tx.enqueue(id, 'create', at);
  });

const edit = (store: TaskStore, id: string, at = 20, full = false) =>
  store.mutate((tx) => tx.enqueue(id, 'update', at, full));

const trash = (store: TaskStore, id: string) =>
  store.mutate(async (tx) => {
    await tx.enqueue(id, 'trash', 30);
    await tx.remove(id);
  });

const change = (store: TaskStore, id: string, changes: Partial<OutboxEntry>) =>
  store.mutate(async (tx) => {
    const entry = await tx.outbox.get(id);
    if (entry) await tx.outbox.update({ ...entry, ...changes });
  });

describe.each(DRIVERS)('outbox order on %s', (_name, open) => {
  const box = useSandbox(open);

  it('enqueue of a new task adds a ready create', async () => {
    const store = await box().store();

    await add(store, A);

    expect(await queue(store)).toEqual([
      {
        seq: 1,
        taskId: A,
        pageId: null,
        op: 'create',
        rev: 1,
        full: false,
        changedAt: 10,
        state: 'ready',
        sentAt: null,
        attempts: 0,
        nextTryAt: null,
        error: null,
        sentTitle: null,
      },
    ]);
  });
});

describe.each(DRIVERS)('outbox later edits on %s', (_name, open) => {
  const box = useSandbox(open);

  it('enqueue after a later edit keeps one row, its seq and its place', async () => {
    const store = await box().store();
    await add(store, B);
    await add(store, A);

    await edit(store, B, 40, true);
    await edit(store, B, 50);

    const rows = (await queue(store)).map((e) => [
      e.seq,
      e.taskId,
      e.op,
      e.rev,
      e.changedAt,
      e.full,
    ]);
    expect(rows).toEqual([
      [1, B, 'create', 3, 50, true],
      [2, A, 'create', 1, 10, false],
    ]);
  });
});

describe.each(DRIVERS)('outbox create or update on %s', (_name, open) => {
  const box = useSandbox(open);

  it('enqueue of an update for a task Notion never had sends a create', async () => {
    const store = await box().store();
    await store.mutate((tx) => tx.put(task()));

    await edit(store, A);

    expect((await queue(store)).map((e) => e.op)).toEqual(['create']);
  });

  it('enqueue for a linked task sends an update with its page', async () => {
    const store = await box().store();
    await add(store, A, 10, PAGE);

    expect((await queue(store)).map((e) => [e.op, e.pageId])).toEqual([['update', PAGE]]);
  });

  it('enqueue without a task row throws and saves nothing', async () => {
    const store = await box().store();

    await expect(edit(store, A)).rejects.toThrow(StoreDataError);

    expect([await queue(store), await store.storeSeq()]).toEqual([[], 1]);
  });
});

describe.each(DRIVERS)('outbox trash on %s', (_name, open) => {
  const box = useSandbox(open);

  it.each<OutboxState>(['ready', 'failed'])(
    'trash of a %s unsent create removes the row',
    async (state) => {
      const store = await box().store();
      await add(store, A);
      await change(store, A, { state });

      await trash(store, A);

      expect([await queue(store), await store.all()]).toEqual([[], []]);
    },
  );

  it.each<OutboxState>(['sending', 'uncertain'])(
    'trash of a %s create keeps a trash row, as the page may exist',
    async (state) => {
      const store = await box().store();
      await add(store, A);
      await change(store, A, { state, sentAt: 15 });

      await trash(store, A);

      const rows = (await queue(store)).map((e) => [e.op, e.state, e.sentAt, e.pageId]);
      expect(rows).toEqual([['trash', state, 15, null]]);
    },
  );
});

describe.each(DRIVERS)('outbox trash of a task on %s', (_name, open) => {
  const box = useSandbox(open);

  it('trash of a linked task keeps the page id after the task row is gone', async () => {
    const store = await box().store();
    await add(store, A, 10, PAGE);

    await trash(store, A);

    const rows = (await queue(store)).map((e) => [e.seq, e.op, e.pageId, e.rev]);
    expect([rows, await store.all()]).toEqual([[[1, 'trash', PAGE, 2]], []]);
  });

  it('trash of a task with no page and no change leaves the queue empty', async () => {
    const store = await box().store();
    await store.mutate((tx) => tx.put(task()));

    await trash(store, A);

    expect(await queue(store)).toEqual([]);
  });

  it('enqueue after a trashed task is put back sends an update with a higher rev', async () => {
    const store = await box().store();
    await add(store, A, 10, PAGE);
    await trash(store, A);

    await add(store, A, 40, PAGE);

    expect((await queue(store)).map((e) => [e.seq, e.op, e.rev])).toEqual([[1, 'update', 3]]);
  });
});

describe.each(DRIVERS)('outbox sending on %s', (_name, open) => {
  const box = useSandbox(open);
  const failed = { state: 'failed', attempts: 3, nextTryAt: 99, error: '400' } as const;

  it('enqueue after a failure makes the row ready again', async () => {
    const store = await box().store();
    await add(store, A);
    await change(store, A, failed);

    await edit(store, A);

    const [e] = await queue(store);
    expect([e?.state, e?.attempts, e?.nextTryAt, e?.error]).toEqual(['ready', 0, null, null]);
  });

  it('enqueue during sending keeps the state and raises rev', async () => {
    const store = await box().store();
    await add(store, A);
    await change(store, A, { state: 'sending', sentAt: 15 });

    await edit(store, A);

    const [e] = await queue(store);
    expect([e?.state, e?.sentAt, e?.rev]).toEqual(['sending', 15, 2]);
  });
});

describe.each(DRIVERS)('outbox rows on %s', (_name, open) => {
  const box = useSandbox(open);

  it('outbox remove and update of a task with no row change nothing else', async () => {
    const store = await box().store();
    await add(store, A);
    const [entry] = await queue(store);

    await store.mutate(async (tx) => {
      if (entry) await tx.outbox.update({ ...entry, taskId: B });
      await tx.outbox.remove(B);
    });

    expect([await queue(store), await store.mutate((tx) => tx.outbox.get(B))]).toEqual([
      [entry],
      null,
    ]);
  });

  it('outbox all when a row is malformed throws StoreDataError', async () => {
    const store = await box().store();
    await add(store, A);
    await (await box().driver()).write((tx) => tx.run("UPDATE outbox SET state = 'sent'"));

    await expect(queue(store)).rejects.toThrow(StoreDataError);
  });

  it('put over a queued task keeps its local_rev', async () => {
    const store = await box().store();
    await add(store, A);

    await store.mutate((tx) => tx.put(task({ title: 'Renamed' })));

    const driver = await box().driver();
    expect(await driver.read('SELECT local_rev FROM tasks')).toEqual([{ local_rev: 1 }]);
  });
});
