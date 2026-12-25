/**
 * Plans around midnight, shared with PastAlarmTest.kt, which puts them through Kotlin's publish
 * rules. `UPDATE_FIXTURES=1` rewrites past-alarms.json (then run prettier on it).
 */
import { expect, it } from '@jest/globals';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { buildAlarmPlan } from '../../../src/domain/alarmPlan';
import { clockOf, dayOf, type Day, type Now } from '../../../src/domain/dates';
import type { Settings } from '../../../src/domain/settings';
import type { Task } from '../../../src/domain/task';
import { task } from '../sqlite/fixtures';

const FILE = join(__dirname, '../../fixtures/shared/past-alarms.json');
const YESTERDAY = dayOf(2026, 12, 30);
const TODAY = dayOf(2026, 12, 31);
const TOMORROW = dayOf(2027, 1, 1);

const at = (day: Day, hours: number, minutes: number): Now => ({
  ms: Date.parse(`${day}T${clockOf(hours, minutes)}:00Z`),
  day,
  time: clockOf(hours, minutes),
});
const settings = {
  morning: clockOf(8, 0),
  evening: clockOf(21, 0),
  remindersOn: true,
  gaveUpOn: null,
} as Settings;

/** One publish: when, and the task alarms it lists (summaries play no part here). */
const publish = (now: Now, t: Task, gaveUpOn: Day | null = null) => ({
  atMs: now.ms,
  alarms: buildAlarmPlan([t], { ...settings, gaveUpOn }, now).filter((a) => a.taskId !== null),
});

const late = task({ day: YESTERDAY, time: clockOf(23, 50) });
const evening = publish(at(YESTERDAY, 23, 0), late);
const night = at(TODAY, 0, 10);
const morning = at(TODAY, 6, 0);
const done = { ...late, done: true, doneOn: YESTERDAY };
const moved = { ...late, day: TOMORROW };

const CASES = {
  unanswered: [evening, publish(night, late), publish(morning, late)],
  missedWhileOff: [evening, publish(morning, late), publish(at(TODAY, 7, 0), late)],
  // The last step reopens the task, long after Kotlin has let go of the alarm.
  doneYesterday: [
    evening,
    publish(night, done),
    publish(at(TODAY, 5, 0), done),
    publish(morning, late),
  ],
  movedYesterday: [evening, publish(night, moved), publish(morning, moved)],
  gaveUpYesterday: [
    evening,
    publish(at(YESTERDAY, 23, 30), late, YESTERDAY),
    publish(night, late, YESTERDAY),
  ],
};

it('the plans around midnight are the ones in past-alarms.json', () => {
  if (process.env.UPDATE_FIXTURES === '1') {
    writeFileSync(FILE, `${JSON.stringify(CASES, null, 2)}\n`);
  }

  expect(CASES).toEqual(JSON.parse(readFileSync(FILE, 'utf8')));
});

it('a task still open and unmoved keeps its past alarm; the others leave it out', () => {
  const ids = (name: keyof typeof CASES) => CASES[name].map((p) => p.alarms.map((a) => a.id));
  const own = `task:${late.id}:2026-12-30T23:50`;
  const next = `task:${late.id}:2027-01-01T23:50`;

  expect(ids('unanswered')).toEqual([[own], [own], [own]]);
  expect(ids('missedWhileOff')).toEqual([[own], [own], [own]]);
  expect(ids('doneYesterday')).toEqual([[own], [], [], [own]]);
  expect(ids('movedYesterday')).toEqual([[own], [next], [next]]);
  expect(ids('gaveUpYesterday')).toEqual([[own], [], []]);
});
