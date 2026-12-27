/** What the sync has not finished, read without changing the store. */
import { expect, it } from '@jest/globals';

import { SyncService } from '../../../src/services/sync/syncService';
import { syncFixture } from './syncSetup';

const setup = syncFixture();

it('counts the waiting and the refused changes apart', async () => {
  const s = await setup();
  await s.actions.add({ title: 'A', day: null, time: null, deadline: null });
  await s.actions.add({ title: 'B', day: null, time: null, deadline: null });
  await s.store.mutate(async (tx) => {
    const [first] = await tx.outbox.all();
    if (first) await tx.outbox.update({ ...first, state: 'failed' });
  });

  await expect(s.sync.pending()).resolves.toEqual({ waiting: 1, failed: 1, asked: null });
});

it('tells no subscriber and leaves the store as it was', async () => {
  const s = await setup();
  await s.actions.add({ title: 'A', day: null, time: null, deadline: null });
  let told = 0;
  s.store.subscribe(() => (told += 1));
  const seq = await s.store.storeSeq();

  await s.sync.pending();
  await new Promise((resolve) => setTimeout(resolve, 0));

  expect([told, await s.store.storeSeq()]).toEqual([0, seq]);
});

it('gives the open question offline and after a restart', async () => {
  const s = await setup();
  await s.pulled({ title: 'One' });
  await s.pulled({ title: 'Two' });
  s.notion.empty = true;
  await s.sync.syncNow('manual');
  const open = await s.sync.pending();
  s.notion.fail('offline');
  await s.sync.syncNow('manual');

  const restarted = new SyncService(s.deps);

  expect(open.asked).toBe(2);
  expect((await s.state()).kind).toBe('offline');
  expect((await restarted.pending()).asked).toBe(2);
});
