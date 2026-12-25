import { expect, it } from '@jest/globals';

import { clockOf, dayOf, parseClock24, parseDay } from '../../src/domain/dates';
import type { Settings } from '../../src/domain/settings';
import { widgetSnapshot } from '../../src/services/widgetSnapshot';
import { task } from '../adapters/sqlite/fixtures';
import cases from '../fixtures/shared/widget-cases.json';

type SnapshotName = keyof typeof cases.snapshots;

const today = dayOf(2026, 12, 24);

const settings = (changes: Partial<Settings>): Settings => ({
  morning: clockOf(8, 0),
  evening: clockOf(21, 0),
  remindersOn: true,
  hideNamesOnWidget: false,
  characterSoundsOn: true,
  selectedPackId: 'crew',
  gaveUpOn: null,
  dataSourceId: null,
  databaseName: null,
  backupFolderUri: null,
  lastBackup: null,
  sync: { kind: 'not_connected' },
  ...changes,
});

/** Hidden names are blank in the fixture, so the tasks behind it get one that must not show. */
const PRIVATE_TITLE = 'Made-up private name';

/** The tasks a shared snapshot was made from, and the snapshot TypeScript makes of them. */
function built(name: SnapshotName) {
  const shared = cases.snapshots[name];
  const tasks = shared.days.flatMap((day) =>
    day.rows.map((row, i) =>
      task({
        id: row.taskId,
        title: row.title || PRIVATE_TITLE,
        day: parseDay(day.day),
        time: row.time === null ? null : parseClock24(row.time),
        done: row.done,
        createdAt: i,
      }),
    ),
  );
  const gaveUpOn = shared.gaveUpOn === null ? null : parseDay(shared.gaveUpOn);
  const chosen = settings({ hideNamesOnWidget: shared.hideNames, gaveUpOn });
  return widgetSnapshot(tasks, chosen, today, shared.connected, () => null);
}

/**
 * The shared rows were numbered by hand, but a timed task ranks first. So rows are matched by
 * task, and their place and `order` are left to the rank tests.
 */
const byTask = <T extends { taskId: string; order: number }>(rows: T[]) =>
  [...rows].sort((a, b) => a.taskId.localeCompare(b.taskId)).map((row) => ({ ...row, order: 0 }));

const comparable = <D extends { rows: { taskId: string; order: number }[] }>(days: D[]) =>
  days.map((day) => ({ ...day, rows: byTask(day.rows) }));

it.each(cases.cases)('widgetSnapshot holds what the shared case needs: $name', (shared) => {
  const name = shared.snapshot as SnapshotName;
  const expected = cases.snapshots[name];

  const snapshot = built(name);

  const days = snapshot.days.slice(0, expected.days.length);
  expect({ ...snapshot, days: comparable(days) }).toEqual({
    ...expected,
    days: comparable(expected.days),
  });
  // What Kotlin shows for this case comes out of the data: it writes no words of its own.
  const day = snapshot.days.find((d) => d.day === shared.now.day);
  if (shared.expected.status !== 'day') return;
  const lines = [
    ...(day?.faces.map((f) => f.line) ?? []),
    ...(day?.rows.map((r) => r.lateLine) ?? []),
    day?.givenUp.line,
    day?.tooMany,
  ];
  expect(lines).toContain(shared.expected.line);
  expect(day?.movedLine).toBe(shared.expected.movedLine);
});

it('widgetSnapshot with names hidden holds no task name or note in any of the 8 days', () => {
  const tasks = Array.from({ length: 8 }, (_, i) =>
    task({
      id: `00000000-0000-4000-8000-00000000000${i}`,
      title: `${PRIVATE_TITLE} ${i}`,
      notes: PRIVATE_TITLE,
      day: dayOf(2026, 12, 24 + i),
      deadline: dayOf(2026, 12, 24),
      done: i % 2 === 1,
    }),
  );

  const snapshot = widgetSnapshot(
    tasks,
    settings({ hideNamesOnWidget: true }),
    today,
    true,
    () => null,
  );

  expect(snapshot.days.map((d) => d.total)).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
  expect(JSON.stringify(snapshot)).not.toContain(PRIVATE_TITLE);
});
