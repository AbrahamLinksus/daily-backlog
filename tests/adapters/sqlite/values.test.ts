/** What goes in comes out: every column, every setting, unusual text, bad stored values. */
import { describe, expect, it } from '@jest/globals';

import { clockOf, dayOf } from '../../../src/domain/dates';
import { StoreDataError } from '../../../src/domain/errors';
import type { Settings, SyncState } from '../../../src/domain/settings';
import type { StoredTask, TaskStore } from '../../../src/ports/store';
import { DRIVERS, task, useSandbox } from './fixtures';

const full = task({
  notionPageId: '00000000-0000-4000-8000-0000000000aa',
  day: dayOf(2028, 2, 29),
  time: clockOf(0, 0),
  deadline: dayOf(2027, 1, 1),
  done: true,
  doneOn: dayOf(2026, 12, 31),
  notes: 'line one\nline two\ttabbed',
  source: 'Notion',
  plainLabels: true,
  labels: { done: 'Did it', snooze: 'Later', tomorrow: 'Mañana', pick: '✅' },
  createdAt: 1_798_761_599_999,
  changedAt: Number.MAX_SAFE_INTEGER,
  snoozedUntil: 0,
});

const TITLES: [string, string][] = [
  ['emoji', '🌵 👩‍👩‍👧 🇵🇭 done?'],
  ['quotes', `It's "quoted" \`back\` \\slash`],
  ['SQL', "x'); DROP TABLE tasks; --"],
  ['placeholders', '? :name $1 % _'],
  ['right to left and combining', 'مرحبا e\u0301'],
  ['very long', 'é🌵'.repeat(50_000)],
  ['empty', ''],
];

const SETTINGS: Settings = {
  morning: clockOf(0, 0),
  evening: clockOf(23, 59),
  remindersOn: false,
  hideNamesOnWidget: true,
  characterSoundsOn: false,
  selectedPackId: '00000000-pack "two" 🌵',
  gaveUpOn: dayOf(2026, 12, 31),
  dataSourceId: '00000000-source',
  databaseName: "Sam's list",
  backupFolderUri: 'content://example/tree/backup%3A1',
  lastBackup: { day: dayOf(2027, 1, 1), ok: false },
  sync: { kind: 'missing_column', name: 'Day' },
};
const KEYS = Object.keys(SETTINGS) as (keyof Settings)[];

const SYNC: SyncState[] = [
  { kind: 'not_connected' },
  { kind: 'ok', at: 1 },
  { kind: 'offline', since: 2 },
  { kind: 'no_access' },
  { kind: 'missing_column', name: 'Time' },
  { kind: 'busy', until: 3 },
  { kind: 'ask_empty', count: 4 },
];

const readSettings = (store: TaskStore, keys: (keyof Settings)[]) =>
  store.mutate(async (tx) => {
    const values: unknown[] = [];
    for (const key of keys) values.push(await tx.getSetting(key));
    return values;
  });

describe.each(DRIVERS)('task values on %s', (_name, open) => {
  const box = useSandbox(open);

  const roundTrip = async (saved: StoredTask) => {
    await (await box().store()).mutate((tx) => tx.put(saved));
    return (await box().store()).all();
  };

  it('put with every column filled reads all of them back after reopening', async () => {
    expect(await roundTrip(full)).toEqual([full]);
  });

  it.each(TITLES)('put with a %s title reads it back unchanged', async (_kind, title) => {
    expect(await roundTrip(task({ title }))).toEqual([task({ title })]);
  });

  it('put over a full task with empty values clears them', async () => {
    const store = await box().store();
    await store.mutate((tx) => tx.put(full));
    const cleared = task({ day: null, time: null });

    await store.mutate((tx) => tx.put(cleared));

    expect(await store.all()).toEqual([cleared]);
  });

  it('get and remove of an unknown id find and change nothing', async () => {
    const store = await box().store();
    await store.mutate((tx) => tx.put(task()));

    const found = await store.mutate(async (tx) => {
      await tx.remove('00000000-missing');
      return tx.get('00000000-missing');
    });

    expect([found, await store.all()]).toEqual([null, [task()]]);
  });
});

describe.each(DRIVERS)('settings and counters on %s', (_name, open) => {
  const box = useSandbox(open);

  it('setSetting for every key reads each back after reopening', async () => {
    await (
      await box().store()
    ).mutate(async (tx) => {
      for (const key of KEYS) await tx.setSetting(key, SETTINGS[key]);
    });

    const store = await box().store();

    expect(await readSettings(store, KEYS)).toEqual(KEYS.map((key) => SETTINGS[key]));
  });

  it.each(SYNC)('setSetting for sync state $kind reads it back', async (state) => {
    const store = await box().store();
    await store.mutate((tx) => tx.setSetting('sync', state));

    expect(await readSettings(store, ['sync'])).toEqual([state]);
  });
});

describe.each(DRIVERS)('later changes on %s', (_name, open) => {
  const box = useSandbox(open);

  it('setSetting twice keeps the last value, and null clears it', async () => {
    const store = await box().store();
    await store.mutate((tx) => tx.setSetting('gaveUpOn', dayOf(2026, 12, 24)));

    await store.mutate((tx) => tx.setSetting('gaveUpOn', null));

    expect(await readSettings(store, ['gaveUpOn'])).toEqual([null]);
  });

  it('storeSeq and applied actions when reopened are still there', async () => {
    const first = await box().store();
    await first.mutate((tx) => tx.markActionApplied('00000000-action'));
    const store = await box().store();
    const before = await store.storeSeq();

    const again = await store.mutate((tx) => tx.markActionApplied('00000000-action'));

    expect([before, again, await store.storeSeq()]).toEqual([1, false, 2]);
  });
});

const BAD_SETTINGS: [keyof Settings, string, unknown][] = [
  ['morning', '"9:00"', '08:00'],
  ['remindersOn', '"yes"', true],
  ['gaveUpOn', '"2027-02-29"', null],
  ['lastBackup', '{"day":"2027-01-01"}', null],
  ['sync', '{"kind":"ok","at":"1"}', { kind: 'not_connected' }],
  ['sync', '{"kind":"toString"}', { kind: 'not_connected' }],
  ['sync', 'null', { kind: 'not_connected' }],
];

const BAD_COLUMNS = [
  "source = 'Email'",
  "time = '24:00'",
  "deadline = '2027-02-29'",
  "done = 'yes'",
  "created_at = 'now'",
  "title = x'00'",
];

describe.each(DRIVERS)('bad stored values on %s', (_name, open) => {
  const box = useSandbox(open);

  it.each(BAD_SETTINGS)('getSetting %s stored as %s gives the default', async (key, json, want) => {
    const store = await box().store();
    await (
      await box().driver()
    ).write((tx) => tx.run('INSERT INTO settings VALUES (?, ?)', [key, json]));

    expect(await readSettings(store, [key])).toEqual([want]);
  });

  it.each(BAD_COLUMNS)('all with %s throws StoreDataError', async (change) => {
    const store = await box().store();
    await store.mutate((tx) => tx.put(task()));
    await (await box().driver()).write((tx) => tx.run(`UPDATE tasks SET ${change}`));

    await expect(store.all()).rejects.toThrow(StoreDataError);
  });
});
