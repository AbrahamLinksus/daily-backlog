import { clockOf, dayOf } from '../../../src/domain/dates';
import type { RemoteFields, RemoteTask, ZoneClock } from '../../../src/domain/sync/mapping';
import type { Task } from '../../../src/domain/task';

/** A zone at a fixed number of minutes from UTC. */
export const zoneAt =
  (offset: number): ZoneClock =>
  (ms) => {
    const at = new Date(ms + offset * 60_000);
    return {
      day: dayOf(at.getUTCFullYear(), at.getUTCMonth() + 1, at.getUTCDate()),
      time: clockOf(at.getUTCHours(), at.getUTCMinutes()),
    };
  };

export const fields = (over: Partial<RemoteFields> = {}): RemoteFields => ({
  title: 'Made-up task',
  day: null,
  deadline: null,
  done: false,
  doneOn: null,
  notes: '',
  source: 'App',
  plainLabels: false,
  doneLabel: '',
  snoozeLabel: '',
  tomorrowLabel: '',
  pickLabel: '',
  ...over,
});

export const remote = (over: Partial<RemoteFields>, edited: string): RemoteTask => ({
  pageId: '00000000-0000-4000-8000-000000000001',
  createdMs: Date.parse('2026-12-20T08:00:00.000Z'),
  editedMs: Date.parse(edited),
  fields: fields(over),
});

export const task = (over: Partial<Task> = {}): Task => ({
  id: 'task-1',
  notionPageId: '00000000-0000-4000-8000-000000000001',
  title: 'Made-up task',
  day: null,
  time: null,
  deadline: null,
  done: false,
  doneOn: null,
  notes: '',
  source: 'App',
  plainLabels: false,
  labels: { done: '', snooze: '', tomorrow: '', pick: '' },
  createdAt: 0,
  snoozedUntil: null,
  ...over,
});
