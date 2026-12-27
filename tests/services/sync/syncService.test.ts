/** A restore still to be sent, and what a sync as a whole does with failures and taps. */
import { expect, it } from '@jest/globals';

import { KeyVaultError, NotionOfflineError, StoreBusyError } from '../../../src/domain/errors';
import { action } from '../../fakes/fakeNative';
import { MINUTE, syncFixture } from './syncSetup';

const setup = syncFixture({ sends: false });

// A restored task (a full change).
it.each([
  ['source', { source: 'Chat' }],
  ['plain labels', { plainLabels: true }],
  ['done label', { doneLabel: 'Other' }],
  ['pick label', { pickLabel: 'Other' }],
] as const)('syncNow does not settle it while the %s differs', async (_name, patch) => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam', source: 'App' });
  s.later(2 * MINUTE);
  await s.edit(task.id, {}, { full: true });
  await s.inNotion(task.notionPageId, patch);

  await s.sync.syncNow('open');

  expect(await s.queued()).toMatchObject([{ full: true }]);
  expect(await s.get(task.id)).toMatchObject({ source: 'App', plainLabels: false });
  expect((await s.get(task.id))?.labels).toEqual(task.labels);
});

it('syncNow settles it once all 12 columns are the same', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam', source: 'Chat', doneLabel: 'Rang it' });
  await s.edit(task.id, {}, { full: true });

  await s.sync.syncNow('open');

  expect(await s.queued()).toEqual([]);
});

it('syncNow does not compare a restore with what was agreed before it', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam', day: '2026-12-25T09:00:00+01:00' });
  const { fields } = s.rowOf(task.notionPageId).task;
  await s.store.mutate((tx) =>
    tx.sync.setRecord(task.id, {
      base: {
        fields: { ...fields, day: '2026-12-25T09:00:00+09:00' },
        day: task.day,
        time: task.time,
      },
      remoteEditedAt: null,
      missingSince: null,
    }),
  );
  await s.edit(task.id, {}, { full: true });

  await s.sync.syncNow('open');

  expect(await s.queued()).toEqual([]);
});

it('syncNow takes a later Notion row over it', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam' });
  await s.edit(task.id, {}, { full: true });
  s.later(2 * MINUTE);
  await s.inNotion(task.notionPageId, { title: 'Newer' });

  await s.sync.syncNow('open');

  expect(await s.titles()).toEqual(['Newer']);
  expect(await s.queued()).toEqual([]);
});

// The sync as a whole.
it('syncNow without a database does not ask Notion', async () => {
  const s = await setup();
  await s.store.mutate((tx) => tx.setSetting('dataSourceId', null));

  expect(await s.sync.syncNow('manual')).toEqual({ kind: 'not_connected' });
  expect(s.notion.calls).toEqual([]);
});

it('syncNow for a change within a minute of a read does not read', async () => {
  const s = await setup();
  await s.sync.syncNow('open');
  s.notion.calls.length = 0;
  s.later(MINUTE);

  await s.sync.syncNow('change');

  expect(s.notion.calls).toEqual([]);
});

it('syncNow applies recorded taps before it reads', async () => {
  const s = await setup();
  const task = await s.pulled({ title: 'Call Sam' });
  s.native.pending = [action({ taskId: task.id, at: s.clock.value.ms })];

  await s.sync.syncNow('open');

  expect(await s.get(task.id)).toMatchObject({ done: true });
  expect(await s.queued()).toHaveLength(1);
});

it('syncNow offline keeps the tasks and says since when', async () => {
  const s = await setup();
  await s.pulled({ title: 'Call Sam' });
  s.notion.fail('offline', 'offline');
  const since = s.clock.value.ms;

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'offline', since });
  s.later(MINUTE);
  expect(await s.sync.syncNow('open')).toEqual({ kind: 'offline', since });
  expect(await s.titles()).toEqual(['Call Sam']);
});

it.each([
  ['no_access', { kind: 'no_access' }],
  ['wrong_key', { kind: 'no_access' }],
] as const)('syncNow with %s reports it and deletes nothing', async (failure, expected) => {
  const s = await setup();
  await s.pulled({ title: 'Call Sam' });
  s.notion.fail(failure);

  expect(await s.sync.syncNow('open')).toEqual(expected);
  expect(await s.titles()).toEqual(['Call Sam']);
});

it('syncNow with a renamed column names it', async () => {
  const s = await setup();
  s.notion.renameColumn('Done on', 'Finished');

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'missing_column', name: 'Done on' });
});

it('syncNow when Notion is busy says until when', async () => {
  const s = await setup();
  s.notion.busy(120);

  expect(await s.sync.syncNow('open')).toEqual({
    kind: 'busy',
    until: s.clock.value.ms + 120_000,
  });
});

it.each(['server_error', 'bad_answer', 'bad_request', 'timeout'] as const)(
  'syncNow with %s says that reading failed and logs it',
  async (failure) => {
    const s = await setup();
    await s.pulled({ title: 'Call Sam' });
    s.later(MINUTE);
    s.notion.fail(failure);

    expect(await s.sync.syncNow('open')).toEqual({ kind: 'read_failed' });
    expect(s.logger.lines.map((line) => line.event)).toContain('sync.failed');
  },
);

it('syncNow lets an error that is not expected through and frees the lease', async () => {
  const s = await setup();
  s.deps.notion.queryRange = async () => {
    throw new TypeError('broken');
  };

  await expect(s.sync.syncNow('open')).rejects.toThrow(TypeError);
  s.deps.notion.queryRange = async () => {
    throw new NotionOfflineError('/fake');
  };
  expect(await s.sync.syncNow('open')).toMatchObject({ kind: 'offline' });
});

it('syncNow with a key that cannot be read keeps the last state', async () => {
  const s = await setup();
  s.notion.queryRange = async () => {
    throw new KeyVaultError('secure storage: read failed');
  };

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'not_connected' });
});

it('syncNow while the store stays busy keeps the last state', async () => {
  const s = await setup();
  s.deps.drain = {
    drain: async () => {
      throw new StoreBusyError('busy');
    },
  };

  expect(await s.sync.syncNow('open')).toEqual({ kind: 'not_connected' });
  expect(s.notion.calls).toEqual([]);
});

it('syncNow while another holds the lease still publishes', async () => {
  const s = await setup();
  await s.store.mutate((tx) => tx.sync.setMark('lease', s.clock.value.ms + MINUTE));
  const published = s.native.published.length;

  await s.sync.syncNow('open');

  expect(s.native.published.length).toBeGreaterThan(published);
  expect(s.notion.calls).toEqual([]);
});
