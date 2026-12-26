import { expect, it } from '@jest/globals';

import { dayOf } from '../../src/domain/dates';
import { NotABackupError, NotionOfflineError } from '../../src/domain/errors';
import { task } from '../adapters/sqlite/fixtures';
import { action } from '../fakes/fakeNative';
import {
  fileText,
  id,
  MADE,
  NOW,
  page,
  RESTORED,
  SETTINGS,
  URI,
  restoreFixture,
} from './restoreSetup';

const setup = restoreFixture();
const good = () => fileText([task()]);

it('gives the day and the count of a backup', async () => {
  const s = await setup();
  s.picked.files.set(URI, good());

  await expect(s.backup.open(URI)).resolves.toMatchObject({ day: '2026-12-20', count: 1 });
});

it.each([
  ['an empty file', ''],
  ['a half file', good().slice(0, good().length / 2)],
  ['a file short of its last character', good().slice(0, -1)],
  ['another file', '{"name":"x"}'],
  ['a list', '[]'],
  ['binary noise', '\u0000\u0001PK'],
  ['a backup of a newer version', good().replace('"format":1', '"format":2')],
  ['a backup of another app', good().replace('daily-backlog', 'other-app')],
  ['a damaged task', good().replace('"done":false', '"done":"no"')],
  ['a task twice', fileText([task(), task()])],
  [
    'a Notion page twice',
    fileText([task({ notionPageId: page(1) }), task({ id: id(2), notionPageId: page(1) })]),
  ],
])('refuses %s', async (_name, text) => {
  const s = await setup();
  await s.seed();
  s.picked.files.set(URI, text);
  const before = await s.state();

  await expect(s.backup.open(URI)).rejects.toThrow(NotABackupError);
  expect(await s.state()).toEqual(before);
});

it('refuses a file that cannot be read', async () => {
  const s = await setup();

  await expect(s.backup.open(URI)).rejects.toThrow(NotABackupError);
});

it('lists what would be removed and changes nothing', async () => {
  const s = await setup();
  await s.seed();
  const before = await s.state();

  const { shown } = await s.pick(s.FILE_TEXT);

  expect(shown.remove.map((t) => t.title)).toEqual(['Added since']);
  expect(shown.update.map((t) => t.title)).toEqual(['Water the plants']);
  expect(shown.create.map((t) => t.title)).toEqual(['Deleted since']);
  expect(shown.storeSeq).toBe(await s.store.storeSeq());
  expect(await s.state()).toEqual(before);
  expect(s.copies.names()).toEqual([]);
});

it('fails without internet when Notion is connected', async () => {
  const s = await setup();
  s.sync.error = new NotionOfflineError('/fake');

  await expect(s.pick(good())).rejects.toThrow(NotionOfflineError);
});

it('counts a tap that is still waiting on the phone', async () => {
  const s = await setup();
  await s.seed();
  s.native.pending.push(action({ taskId: id(1) }));

  await s.pick(s.FILE_TEXT);

  expect((await s.store.all()).find((t) => t.id === id(1))?.done).toBe(true);
});

it('makes the phone match the file, queued in full', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);

  await expect(s.backup.restore(file, shown)).resolves.toEqual({ kind: 'done' });

  expect(await s.titles()).toEqual(RESTORED);
  const rows = await s.store.mutate((tx) => tx.all());
  expect(rows.map((t) => t.changedAt)).toEqual([NOW, NOW]);
  expect(await s.queued()).toEqual([
    expect.objectContaining({ task_id: id(1), op: 'update', full: 1, page_id: page(1) }),
    expect.objectContaining({ task_id: id(3), op: 'create', full: 1, page_id: null }),
  ]);
});

it('applies the settings and brings reminders and widget up to date', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);

  await s.backup.restore(file, shown);
  await s.publisher.publishChecked();

  for (const key of Object.keys(SETTINGS) as (keyof typeof SETTINGS)[]) {
    expect(await s.store.setting(key)).toBe(SETTINGS[key]);
  }
  expect(s.native.published[0]).toMatchObject({ quietPast: true, snapshot: { hideNames: true } });
  expect(s.sender.asked).toBe(1);
});

it('asks Notion again before it applies', async () => {
  const s = await setup();
  await s.seed();
  const { file, shown } = await s.pick(s.FILE_TEXT);
  s.sync.error = new NotionOfflineError('/fake');
  const before = await s.state();

  await expect(s.backup.restore(file, shown)).rejects.toThrow(NotionOfflineError);
  expect(await s.state()).toEqual(before);
  expect(s.copies.names()).toEqual([]);
});

it('does not restore a snooze that is past', async () => {
  const s = await setup();
  const snoozed = (n: number, until: number) => task({ id: id(n), snoozedUntil: until });
  const { file, shown } = await s.pick(fileText([snoozed(1, NOW - 1), snoozed(2, NOW + 1)]));

  await s.backup.restore(file, shown);

  expect((await s.store.all()).map((t) => t.snoozedUntil)).toEqual([null, NOW + 1]);
});

it('leaves done tasks from before the range of the file', async () => {
  const s = await setup();
  const old = task({ id: id(5), title: 'Old', done: true, doneOn: dayOf(2026, 10, 1) });
  await s.put({ ...old, createdAt: MADE + 60_000 });
  const { file, shown } = await s.pick(fileText([]));

  await s.backup.restore(file, shown);

  expect(shown.remove).toEqual([]);
  expect(await s.titles()).toEqual(['Old']);
  expect(await s.queued()).toEqual([]);
});

it('brings back a done task that has left the phone, from the row in Notion', async () => {
  const s = await setup();
  const done = { done: true, doneOn: dayOf(2026, 11, 22), notionPageId: page(4) };
  s.sync.older = [task({ ...done, id: id(9), title: 'Paid' })];
  const { file, shown } = await s.pick(fileText([task({ ...done, title: 'Paid rent' })]));

  await s.backup.restore(file, shown);

  expect(await s.titles()).toEqual(['Paid rent']);
  expect(await s.queued()).toEqual([expect.objectContaining({ op: 'update', page_id: page(4) })]);
});

it('leaves a task whose only difference is a snooze that is over', async () => {
  const s = await setup();
  await s.put(task({ id: id(1), snoozedUntil: NOW - 1 }));

  const { shown } = await s.pick(fileText([task({ id: id(1) })]));

  expect(shown.update).toEqual([]);
});

it('restores a coming snooze without queueing it for Notion', async () => {
  const s = await setup();
  await s.put(task({ id: id(1) }));
  const { file, shown } = await s.pick(fileText([task({ id: id(1), snoozedUntil: NOW + 1 })]));

  await s.backup.restore(file, shown);

  expect((await s.store.all())[0]?.snoozedUntil).toBe(NOW + 1);
  expect(await s.queued()).toEqual([]);
});
