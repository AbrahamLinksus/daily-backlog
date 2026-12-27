/** The sync's columns and numbers (LLD §3.3, D-86). */
import { describe, expect, it } from '@jest/globals';

import type { SyncRecord } from '../../../src/ports/store';
import { openFakeExpo, task, useSandbox } from './fixtures';

const ID = task().id;
const FIELDS = {
  ...{ title: 'Water', day: null, deadline: null, done: false, doneOn: null, notes: '' },
  ...{ source: '', plainLabels: false, doneLabel: '', snoozeLabel: '' },
  ...{ tomorrowLabel: '', pickLabel: '' },
};
const RECORD: SyncRecord = {
  base: { fields: FIELDS, day: null, time: null },
  remoteEditedAt: Date.parse('2026-12-24T12:00:00.000Z'),
  missingSince: 5,
};

async function withTask(box: ReturnType<typeof useSandbox>) {
  const store = await box().store();
  await store.mutate((tx) => tx.put(task()));
  return store;
}

describe('the sync record', () => {
  const box = useSandbox(openFakeExpo);

  it('record after setRecord reads it back, and put and enqueue leave it', async () => {
    const store = await withTask(box);
    await store.mutate(async (tx) => {
      await tx.sync.setRecord(ID, RECORD);
      await tx.put(task({ title: 'Changed' }));
      await tx.enqueue(ID, 'update', 2);
    });

    expect(await store.mutate((tx) => tx.sync.record(ID))).toEqual(RECORD);
  });

  it.each([
    ['not JSON', '{'],
    ['a row only', JSON.stringify(FIELDS)],
    ['a wrong column', JSON.stringify({ fields: { ...FIELDS, done: 1 }, day: null, time: null })],
    ['a wrong day', JSON.stringify({ fields: FIELDS, day: 'soon', time: null })],
  ])('record with %s in base_json is null', async (_name, json) => {
    const store = await withTask(box);
    const driver = await box().driver();
    await driver.write((tx) => tx.run('UPDATE tasks SET base_json = ?', [json]));

    expect(await store.mutate((tx) => tx.sync.record(ID))).toBeNull();
  });

  it('setMark with null removes the mark', async () => {
    const store = await box().store();
    await store.mutate((tx) => tx.sync.setMark('lease', 7));
    expect(await store.mutate((tx) => tx.sync.mark('lease'))).toBe(7);

    await store.mutate((tx) => tx.sync.setMark('lease', null));

    expect(await store.mutate((tx) => tx.sync.mark('lease'))).toBeNull();
  });
});
