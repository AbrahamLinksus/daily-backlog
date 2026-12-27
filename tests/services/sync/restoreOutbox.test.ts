/** What a restore leaves to send for a task that went to Notion's trash, and how it is sent. */
import { expect, it } from '@jest/globals';

import { SyncLease } from '../../../src/services/sync/lease';
import { Push } from '../../../src/services/sync/push';
import { task } from '../../adapters/sqlite/fixtures';
import { FAKE_SOURCE, FakeNotion } from '../../fakes/FakeNotion';
import { FakeIds } from '../../fakes/fakes';
import { fileText, id, restoreFixture } from '../restoreSetup';

const setup = restoreFixture();
type Services = Awaited<ReturnType<typeof setup>>;

/** The real sender, as a sync that has just read runs it. */
async function send(s: Services, notion: FakeNotion) {
  const lease = await SyncLease.take(s.store, s.clock);
  if (!lease) throw new Error('no lease');
  const state = { kind: 'ok', at: 0 } as const;
  const push = new Push({ notion, clock: s.clock, logger: s.logger, ids: new FakeIds() });
  await push.run({ dataSourceId: FAKE_SOURCE, lease, state, manual: false, read: true });
  await lease.end(state);
}

async function onNotion() {
  const s = await setup();
  const notion = new FakeNotion();
  const { pageId } = notion.seed({ title: 'Water the plants', source: 'Chat' });
  const held = task({ notionPageId: pageId, source: 'Chat' });
  await s.put(held);
  const trash = () =>
    s.store.mutate(async (tx) => {
      await tx.enqueue(held.id, 'trash', 5);
      await tx.remove(held.id);
    });
  const restore = async (inFile = held) => {
    const { file, shown } = await s.pick(fileText([inFile]));
    await s.backup.restore(file, shown);
  };
  const live = () =>
    [...notion.rows.values()]
      .filter((row) => !row.inTrash)
      .map((row) => [row.task.pageId, row.task.fields.title, row.task.fields.source]);
  return { s, notion, pageId, held, trash, restore, live, one: [[pageId, held.title, 'Chat']] };
}

it('after the trash was sent', async () => {
  const t = await onNotion();
  await t.trash();
  await send(t.s, t.notion);
  expect(t.live()).toEqual([]);

  await t.restore();

  expect(await t.s.queued()).toEqual([
    expect.objectContaining({ op: 'update', page_id: t.pageId, full: 1 }),
  ]);
  await send(t.s, t.notion);
  expect(t.live()).toEqual(t.one);
  expect(t.notion.calls).not.toContain('createPage');
});

it('while the trash still waits to be sent: it is not sent any more', async () => {
  const t = await onNotion();
  await t.trash();

  await t.restore();

  expect(await t.s.queued()).toEqual([
    expect.objectContaining({ op: 'update', page_id: t.pageId, full: 1 }),
  ]);
});

it('while the trash is being sent: the row changes under the sender', async () => {
  const t = await onNotion();
  await t.trash();
  await t.s.store.mutate(async (tx) => {
    const entry = await tx.outbox.get(t.held.id);
    if (entry) await tx.outbox.update({ ...entry, state: 'sending' });
  });
  const [sent] = await t.s.queued();

  await t.restore();

  const [now] = await t.s.queued();
  expect(now).toMatchObject({ op: 'update', state: 'sending', page_id: t.pageId });
  expect(now?.rev).toBeGreaterThan(Number(sent?.rev));
});

it('with a file from before the task was first sent', async () => {
  const t = await onNotion();
  await t.trash();

  await t.restore({ ...t.held, notionPageId: null });

  expect((await t.s.store.all()).map((x) => x.notionPageId)).toEqual([t.pageId]);
  await send(t.s, t.notion);
  expect(t.live()).toEqual(t.one);
});

it('when it was trashed under another id, as after a new phone', async () => {
  const t = await onNotion();
  await t.trash();

  await t.restore({ ...t.held, id: id(8) });

  expect(await t.s.queued()).toEqual([
    expect.objectContaining({ task_id: id(8), op: 'update', page_id: t.pageId }),
  ]);
  await send(t.s, t.notion);
  expect(t.live()).toEqual(t.one);
});

it('queues a removed task for the trash, and nothing for one Notion never had', async () => {
  const t = await onNotion();
  await t.s.put({ ...t.held, createdAt: Date.parse('2026-12-23T00:00:00Z') });
  await t.s.put(task({ id: id(2), createdAt: Date.parse('2026-12-23T00:00:00Z') }));
  const { file, shown } = await t.s.pick(fileText([]));

  await t.s.backup.restore(file, shown);

  expect(await t.s.queued()).toEqual([
    expect.objectContaining({ task_id: t.held.id, op: 'trash', page_id: t.pageId }),
  ]);
});
