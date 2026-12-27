/** Two syncs never overlap (LLD §5.4, "Lease"). */
import { expect, it } from '@jest/globals';

import { SyncService } from '../../../src/services/sync/syncService';
import { MINUTE, syncFixture, type Synced } from './syncSetup';

const setup = syncFixture({ sends: false });

/** Holds every read until it is let go, and counts how many run at once. */
function gated(s: Synced) {
  const real = s.notion.queryRange.bind(s.notion);
  const waiting: (() => void)[] = [];
  const seen = { started: 0, running: 0, most: 0 };
  s.notion.queryRange = async (...args) => {
    seen.started += 1;
    seen.running += 1;
    seen.most = Math.max(seen.most, seen.running);
    await new Promise<void>((resolve) => waiting.push(resolve));
    seen.running -= 1;
    return real(...args);
  };
  const reading = async (count: number) => {
    // Bounded, so that a read that never starts fails the test and does not hang it.
    for (let turn = 0; seen.started < count && turn < 1000; turn += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    expect(seen.started).toBeGreaterThanOrEqual(count);
  };
  return { seen, reading, letGo: () => waiting.shift()?.() };
}

// Two syncs.
it('asked during a sync run once after it, together', async () => {
  const s = await setup();
  const gate = gated(s);
  const first = s.sync.syncNow('open');
  await gate.reading(1);
  const second = s.sync.syncNow('background');
  const third = s.sync.syncNow('manual');

  gate.letGo();
  await gate.reading(2);
  gate.letGo();
  await Promise.all([first, second, third]);

  expect(gate.seen).toMatchObject({ started: 2, most: 1 });
  expect(third).toBe(second);
});

it('of two instances: the second leaves the store alone while the first holds the lease', async () => {
  const s = await setup();
  const gate = gated(s);
  const other = new SyncService(s.deps);
  const first = s.sync.syncNow('open');
  await gate.reading(1);

  expect(await other.syncNow('manual')).toEqual({ kind: 'not_connected' });
  expect(gate.seen.started).toBe(1);
  gate.letGo();
  await first;
  const after = other.syncNow('manual');
  await gate.reading(2);
  gate.letGo();
  expect(await after).toMatchObject({ kind: 'ok' });
});

it('a sync whose lease another took over writes nothing more', async () => {
  const s = await setup();
  s.notion.seed({ title: 'From Notion' });
  const gate = gated(s);
  const slow = s.sync.syncNow('open');
  await gate.reading(1);
  s.later(5 * MINUTE);
  const other = new SyncService(s.deps).syncNow('open');
  await gate.reading(2);

  gate.letGo();
  await slow;
  expect(await s.tasks()).toEqual([]);
  expect(await s.state()).toEqual({ kind: 'not_connected' });
  gate.letGo();
  await other;
  expect(await s.titles()).toEqual(['From Notion']);
});

it('a lease left by a clock that ran ahead does not block', async () => {
  const s = await setup();
  await s.store.mutate((tx) => tx.sync.setMark('lease', s.clock.value.ms + 60 * MINUTE));

  expect(await s.sync.syncNow('open')).toMatchObject({ kind: 'ok' });
});

it('a slow page check still holds the lease against another sync', async () => {
  const s = await setup();
  await s.pulled({ title: 'Stays' });
  const page = s.notion.seed({ title: 'Gone' }).pageId;
  await s.sync.syncNow('open');
  Object.assign(s.rowOf(page), { inTrash: true });
  const query = s.notion.queryRange.bind(s.notion);
  s.notion.queryRange = async (...args) => {
    s.later(70_000);
    return query(...args);
  };
  const getPage = s.notion.getPage.bind(s.notion);
  let other: unknown;
  s.notion.getPage = async (id) => {
    // Once: a second sync that did get in would otherwise start a third, without end.
    s.notion.getPage = getPage;
    s.later(100_000);
    s.notion.calls.length = 0;
    await new SyncService(s.deps).syncNow('open');
    other = [...s.notion.calls];
    return getPage(id);
  };

  await s.sync.syncNow('open');

  expect(other).toEqual([]);
  expect(await s.titles()).toEqual(['Stays']);
});
