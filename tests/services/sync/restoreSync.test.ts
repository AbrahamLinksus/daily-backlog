/** The sync before a restore (LLD §10.4). */
import { describe, expect, it } from '@jest/globals';

import { rangeStart } from '../../../src/domain/backup/format';
import { addDays } from '../../../src/domain/dates';
import {
  MissingColumnError,
  NoAccessError,
  NotionBusyError,
  NotionDataError,
  NotionOfflineError,
  NotionUnavailableError,
  SyncRunningError,
} from '../../../src/domain/errors';
import { SyncBeforeRestore } from '../../../src/services/sync/restoreSync';
import { syncFixture, type Synced } from './syncSetup';

const setup = syncFixture();

async function restoring() {
  const s = await setup();
  const { store, notion, clock, sync } = s;
  const before = new SyncBeforeRestore({ store, notion, clock, sync });
  const today = clock.now().day;
  return { s, before, today, since: addDays(today, -40) };
}

const done = (s: Synced, title: string, ago: number) =>
  s.notion.seed({ title, done: true, doneOn: addDays(s.clock.now().day, -ago) });

describe('without Notion', () => {
  it('asks nothing and gives no task', async () => {
    const { s, before, since } = await restoring();
    await s.store.mutate((tx) => tx.setSetting('sync', { kind: 'not_connected' }));

    await expect(before.beforeRestore(since)).resolves.toEqual([]);
    expect(s.notion.calls).toEqual([]);
  });
});

describe('with Notion', () => {
  it('syncs both ways, then gives the done tasks that have left the phone', async () => {
    const { s, before, since } = await restoring();
    const old = done(s, 'Old', 35);
    done(s, 'Older than the file', 41);
    done(s, 'Recent', 2);
    done(s, '', 35);
    await s.actions.add({ title: 'Made here', day: null, time: null, deadline: null });

    const older = await before.beforeRestore(since);

    expect(await s.titles()).toEqual(['Made here', 'Recent']);
    expect(await s.queued()).toEqual([]);
    expect(older).toEqual([
      expect.objectContaining({
        id: old.pageId,
        notionPageId: old.pageId,
        title: 'Old',
        done: true,
        createdAt: old.createdMs,
        snoozedUntil: null,
      }),
    ]);
  });

  it('gives no task the phone still holds', async () => {
    const { s, before, since } = await restoring();
    const row = done(s, 'Held', 35);
    await s.seed();
    await s.store.mutate(async (tx) => {
      const [held] = await tx.all();
      if (held) await tx.put({ ...held, notionPageId: row.pageId });
    });

    await expect(before.beforeRestore(since)).resolves.toEqual([]);
  });
});

describe('the older tasks', () => {
  it('has nothing older to read for a file of today', async () => {
    const { s, before, today } = await restoring();

    await expect(before.beforeRestore(rangeStart(today))).resolves.toEqual([]);
    expect(s.notion.calls.filter((call) => call.startsWith('queryRange'))).toHaveLength(1);
  });
});

describe('a sync that does not get through', () => {
  it('goes on while the question about an empty Notion is open', async () => {
    const { s, before, since } = await restoring();
    await s.pulled({ title: 'Kept' });
    s.notion.empty = true;

    await expect(before.beforeRestore(since)).resolves.toEqual([]);
    expect((await s.state()).kind).toBe('ask_empty');
  });

  it.each([
    ['offline', NotionOfflineError],
    ['wrong_key', NoAccessError],
    ['bad_answer', NotionUnavailableError],
  ] as const)('stops the restore when the sync ends in %s', async (failure, error) => {
    const { s, before, since } = await restoring();
    s.notion.fail(failure);

    await expect(before.beforeRestore(since)).rejects.toBeInstanceOf(error);
  });

  it('names the column that is missing', async () => {
    const { s, before, today } = await restoring();
    s.notion.columns.Notes = 'select';

    await expect(before.beforeRestore(rangeStart(today))).rejects.toBeInstanceOf(
      MissingColumnError,
    );
  });
});

describe('a sync that reads nothing', () => {
  it('stops when Notion asks to wait', async () => {
    const { s, before, today } = await restoring();
    s.notion.queryRange = async () => {
      throw new NotionBusyError('/fake', s.clock.now().ms + 60_000);
    };

    await expect(before.beforeRestore(rangeStart(today))).rejects.toBeInstanceOf(NotionBusyError);
  });

  it('stops when another sync holds the lease, so nothing was read', async () => {
    const { s, before, since } = await restoring();
    await s.store.mutate(async (tx) => {
      await tx.setSetting('sync', { kind: 'ok', at: s.clock.now().ms - 1000 });
      await tx.sync.setMark('lease', s.clock.now().ms + 1000);
    });

    await expect(before.beforeRestore(since)).rejects.toBeInstanceOf(SyncRunningError);
    expect(s.notion.calls).toEqual([]);
  });
});

describe('while another sync holds the lease', () => {
  it('says so also when the state from before is offline, not that there is no internet', async () => {
    const { s, before, since } = await restoring();
    await s.store.mutate(async (tx) => {
      await tx.setSetting('sync', { kind: 'offline', since: s.clock.now().ms - 1000 });
      await tx.sync.setMark('lease', s.clock.now().ms + 1000);
    });

    await expect(before.beforeRestore(since)).rejects.toBeInstanceOf(SyncRunningError);
  });

  it('stops when the older tasks cannot all be read', async () => {
    const { s, before, since } = await restoring();
    const read = s.notion.queryRange.bind(s.notion);
    s.notion.queryRange = async (ds, from, to) => {
      const answer = await read(ds, from, to);
      return to === undefined ? answer : { ...answer, complete: false };
    };

    await expect(before.beforeRestore(since)).rejects.toBeInstanceOf(NotionDataError);
  });
});
