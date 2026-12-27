/** `SyncService` on the real store, with `FakeNotion`. */
import { jest } from '@jest/globals';

import { clockOf, dayOf } from '../../../src/domain/dates';
import type { RemoteFields } from '../../../src/domain/sync/mapping';
import type { OutboxOp, StoredTask } from '../../../src/ports/store';
import { readPending } from '../../../src/services/sync/pending';
import { Push } from '../../../src/services/sync/push';
import { SyncService, type SyncDeps } from '../../../src/services/sync/syncService';
import { FAKE_SOURCE, FakeNotion } from '../../fakes/FakeNotion';
import { FakeVault } from '../../fakes/fakeVault';
import { servicesFixture } from '../setup';

export const MINUTE = 60_000;

/** Ids apart from those the task actions of the fixture hand out. */
function syncIds() {
  let last = 500;
  return { newId: () => `00000000-0000-4000-8000-000000000${(last += 1)}` };
}

type Services = Awaited<ReturnType<ReturnType<typeof servicesFixture>>>;

/** Reading and changing what the phone holds. */
function phoneSide(s: Services, notion: FakeNotion) {
  const tasks = () => s.store.mutate((tx) => tx.all());
  return {
    tasks,
    titles: async () => (await tasks()).map((t) => t.title).sort(),
    get: (id: string) => s.store.mutate((tx) => tx.get(id)),
    record: (id: string) => s.store.mutate((tx) => tx.sync.record(id)),
    queued: () => s.store.mutate((tx) => tx.outbox.all()),
    state: () => s.store.setting('sync'),
    /** The number the open question shows; 0 while none is open. */
    asked: async () => (await readPending(s.store, s.clock)).asked ?? 0,
    later: (ms: number) => {
      s.clock.value = { ...s.clock.value, ms: s.clock.value.ms + ms };
      notion.nowMs += ms;
    },
    /** A change made on the phone and not yet sent. */
    edit: (
      id: string,
      patch: Partial<StoredTask>,
      { op = 'update' as OutboxOp, full = false } = {},
    ) =>
      s.store.mutate(async (tx) => {
        const held = await tx.get(id);
        if (!held) throw new Error('no task');
        const at = s.clock.value.ms;
        await tx.put({ ...held, ...patch, changedAt: at });
        await tx.enqueue(id, op, at, full);
        if (op === 'trash') await tx.remove(id);
      }),
  };
}

function notionSide(notion: FakeNotion) {
  return {
    /** A change made in Notion now. */
    inNotion: (pageId: string | null, patch: Partial<RemoteFields>) =>
      notion.updatePage(pageId ?? '', patch),
    rowOf: (pageId: string | null) => {
      const row = notion.rows.get(pageId ?? '');
      if (!row) throw new Error('no row');
      return row;
    },
  };
}

/** `sends: false` leaves the sending half out, so that a test of the reading sees what it decided. */
export function syncFixture({ sends = true } = {}) {
  const services = servicesFixture();
  return async () => {
    if (!sends) jest.spyOn(Push.prototype, 'run').mockResolvedValue(undefined);
    const s = await services();
    const notion = new FakeNotion();
    s.clock.value = { ms: notion.nowMs, day: dayOf(2026, 12, 24), time: clockOf(13, 0) };
    await s.store.mutate(async (tx) => {
      await tx.setSetting('dataSourceId', FAKE_SOURCE);
      await tx.setSetting('sync', { kind: 'read_failed' });
    });
    const vault = new FakeVault('test-key');
    const deps: SyncDeps = {
      ...{ store: s.store, notion, drain: s.drain, publisher: s.publisher },
      ...{ clock: s.clock, logger: s.logger, ids: syncIds(), vault },
      // Any other key than the fake one is a wrong key.
      notionFor: (key) => {
        if (!key.startsWith('test-key')) notion.fail('wrong_key');
        return notion;
      },
    };
    const sync = new SyncService(deps);
    const phone = phoneSide(s, notion);

    /** A row in Notion that a sync has already brought to the phone. */
    const pulled = async (fields: Partial<RemoteFields>): Promise<StoredTask> => {
      const row = notion.seed(fields);
      await sync.syncNow('open');
      const found = (await phone.tasks()).find((t) => t.notionPageId === row.pageId);
      if (!found) throw new Error('not pulled');
      return found;
    };
    return { ...s, ...phone, ...notionSide(notion), notion, deps, sync, pulled, vault };
  };
}

export type Synced = Awaited<ReturnType<ReturnType<typeof syncFixture>>>;
