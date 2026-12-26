/**
 * What a restore leaves to send for a task that went to Notion's trash. The sender is not built:
 * `send` below stands in for it, with the rule it has to keep for a full row (LLD §5.2, §10.4).
 */
import { expect, it } from '@jest/globals';

import { wallClock } from '../../../src/domain/dates';
import { toFullFields } from '../../../src/domain/sync/mapping';
import type { OutboxEntry } from '../../../src/ports/store';
import { task } from '../../adapters/sqlite/fixtures';
import { FAKE_SOURCE, FakeNotion } from '../../fakes/FakeNotion';
import { fileText, id, restoreFixture } from '../restoreSetup';

const setup = restoreFixture();
type Services = Awaited<ReturnType<typeof setup>>;

async function send(s: Services, notion: FakeNotion) {
  const entries: OutboxEntry[] = await s.store.mutate((tx) => tx.outbox.all());
  for (const entry of entries) {
    const held = await s.store.mutate((tx) => tx.get(entry.taskId));
    if (!held) await notion.updatePage(entry.pageId ?? '', {}, true);
    else {
      const fields = toFullFields(held, null, wallClock);
      if (entry.pageId === null) await notion.createPage(FAKE_SOURCE, fields);
      else await notion.updatePage(entry.pageId, fields, false);
    }
    await s.store.mutate((tx) => tx.outbox.remove(entry.taskId));
  }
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
