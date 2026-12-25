import { describe, expect, it } from '@jest/globals';

import {
  backupDay,
  backupName,
  buildBackup,
  isOtherFormat,
  parseBackup,
  serializeBackup,
} from '../../../src/domain/backup/format';
import { clockOf, dayOf } from '../../../src/domain/dates';
import { task } from '../../adapters/sqlite/fixtures';

const NOW = { ms: 5000, day: dayOf(2026, 12, 24), time: clockOf(14, 10) };
const SETTINGS = {
  morning: clockOf(7, 0),
  evening: clockOf(22, 30),
  remindersOn: false,
  hideNamesOnWidget: true,
  characterSoundsOn: false,
};
const PAGE = '00000000-0000-4000-8000-0000000000aa';

/** Every field set to something other than its empty value. */
const full = () => {
  const { changedAt, ...rest } = task({
    notionPageId: PAGE,
    title: 'Call "Sam" \u{1F4DE}',
    deadline: dayOf(2026, 12, 31),
    done: true,
    doneOn: dayOf(2026, 12, 23),
    notes: 'line one\nline two',
    source: 'Chat',
    plainLabels: true,
    labels: { done: 'a', snooze: 'b', tomorrow: 'c', pick: 'd' },
    createdAt: 1234,
    snoozedUntil: 9999,
  });
  expect(changedAt).toBe(1);
  return rest;
};
const file = () => buildBackup([full()], SETTINGS, NOW);

describe('the file name', () => {
  it('backupName of 24 Dec 2026 is dated', () => {
    expect(backupName(NOW.day)).toBe('backlog-2026-12-24.json');
    expect(backupDay('backlog-2026-12-24.json')).toBe('2026-12-24');
  });

  it.each([
    'backlog-2026-12-24 (1).json',
    'backlog-2026-12-24.json.bak',
    'backlog-2026-12-24.json ',
    'backlog-2026-12-24.json\n',
    'old-backlog-2026-12-24.json',
    'Backlog-2026-12-24.json',
    'backlog-2026-12-24.JSON',
    'backlog-2026-12-24',
    'backlog-2026-13-01.json',
    'backlog-2026-02-30.json',
    'backlog-26-12-24.json',
    'backlog-2026-12-24-before-restore-1410.json',
    'sub/backlog-2026-12-24.json',
  ])('backupDay of %j is null', (name) => {
    expect(backupDay(name)).toBeNull();
  });
});

it('buildBackup holds the tasks, the range and five settings only', () => {
  const settings = { ...SETTINGS, dataSourceId: 'x', selectedPackId: 'y' };
  const stored = { ...task(), base: 'z' };

  const built = buildBackup([stored], settings, NOW);

  expect(built).toEqual({
    app: 'daily-backlog',
    format: 1,
    createdAt: 5000,
    day: '2026-12-24',
    doneSince: '2026-11-24',
    tasks: [expect.anything()],
    settings: SETTINGS,
  });
  expect(Object.keys(built.tasks[0] ?? {}).sort()).toEqual(Object.keys(full()).sort());
});

it('buildBackup leaves out done tasks from before the range', () => {
  const done = (id: string, doneOn: string | null) =>
    task({ id, done: true, doneOn: doneOn as never });
  const tasks = [
    done('edge', '2026-11-24'),
    done('old', '2026-11-23'),
    done('undated', null),
    task({ id: 'open', doneOn: dayOf(2020, 1, 1) }),
  ];

  const ids = buildBackup(tasks, SETTINGS, NOW).tasks.map((t) => t.id);

  expect(ids).toEqual(['edge', 'undated', 'open']);
});

it('parseBackup gives back everything that was written', () => {
  const empty = task({ id: 'b', title: '', day: null, time: null });
  const built = buildBackup([full(), empty], SETTINGS, NOW);

  expect(parseBackup(serializeBackup(built))).toEqual(built);
});

type Member = Record<string, unknown>;
type Draft = Member & { tasks: [Member & { labels: Member }]; settings: Member };

const broken = (change: (f: Draft) => unknown) => {
  const copy: Draft = JSON.parse(serializeBackup(file()));
  change(copy);
  return JSON.stringify(copy);
};

it.each<[string, (f: Draft) => unknown]>([
  ['another app', (f) => (f.app = 'other')],
  ['a later format', (f) => (f.format = 2)],
  ['no time', (f) => delete f.createdAt],
  ['an unreal day', (f) => (f.day = '2026-02-30')],
  ['no range', (f) => (f.doneSince = null)],
  ['tasks that are no list', (f) => (f.tasks = {} as never)],
  ['a task that is no object', (f) => (f.tasks = [null as never])],
  ['two tasks with one id', (f) => f.tasks.push(...f.tasks)],
  ['an empty id', (f) => (f.tasks[0].id = '')],
  ['a missing title', (f) => delete f.tasks[0].title],
  ['a wrong time', (f) => (f.tasks[0].time = '25:00')],
  ['a wrong source', (f) => (f.tasks[0].source = 'Web')],
  ['a flag as text', (f) => (f.tasks[0].done = 'yes')],
  ['a missing label', (f) => delete f.tasks[0].labels.pick],
  ['no labels', (f) => (f.tasks[0].labels = null as never)],
  ['a time of creation as text', (f) => (f.tasks[0].createdAt = '1')],
  ['no settings', (f) => (f.settings = null as never)],
  ['a wrong setting', (f) => (f.settings.morning = 8)],
])('parseBackup refuses %s', (_name, change) => {
  expect(parseBackup(broken(change))).toBeNull();
});

it('parseBackup refuses a half file and other text', () => {
  const text = serializeBackup(file());

  expect(parseBackup(text.slice(0, -1))).toBeNull();
  expect(parseBackup('')).toBeNull();
  expect(parseBackup('[]')).toBeNull();
  expect(parseBackup('null')).toBeNull();
});

it('parseBackup drops members it does not know', () => {
  const text = broken((f) => {
    f.key = 'x';
    f.tasks[0].base = 'x';
    f.settings.dataSourceId = 'x';
  });

  expect(parseBackup(text)).toEqual(file());
});

it('isOtherFormat knows a file of this app in another format only', () => {
  const later = JSON.stringify({ app: 'daily-backlog', format: 2 });

  expect(isOtherFormat(later)).toBe(true);
  expect(isOtherFormat(serializeBackup(file()))).toBe(false);
  expect(isOtherFormat(JSON.stringify({ app: 'other', format: 2 }))).toBe(false);
  expect(isOtherFormat(later.slice(0, -1))).toBe(false);
});
