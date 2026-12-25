/** A task as the words of its row. All plain values, so that an unchanged row is not redrawn. */
import { calledOff } from '../../../domain/alarmPlan';
import { addDays, clockAt, type Day, type Now } from '../../../domain/dates';
import { labelsFor, plainAction } from '../../../domain/labels';
import type { Task } from '../../../domain/task';
import { dueText, taskMetaText } from '../../../domain/text';

/** None rings with Reminders off, nor one the day called off keeps quiet (D-60). */
function ringsAt(task: Task, now: Now, gaveUpOn: Day | null, remindersOn: boolean): number | null {
  const at = task.snoozedUntil;
  if (!remindersOn || at === null || at <= now.ms) return null;
  return calledOff(at, gaveUpOn) ? null : at;
}

export function rowWords(task: Task, now: Now, gaveUpOn: Day | null = null, remindersOn = true) {
  const due = dueText(task, now.day);
  const at = ringsAt(task, now, gaveUpOn, remindersOn);
  const puns = labelsFor(task);
  const tomorrow: Day = addDays(now.day, 1);
  return {
    id: task.id,
    title: task.title,
    due: due?.text ?? null,
    dueHot: due?.hot ?? false,
    reminder: at === null ? null : taskMetaText.reminderAt(clockAt(at)),
    fromChat: task.source === 'Chat',
    donePun: puns.done,
    snoozePun: puns.snooze,
    tomorrowPun: puns.tomorrow,
    pickPun: puns.pick,
    doneAction: plainAction('done', tomorrow),
    snoozeAction: plainAction('snooze', tomorrow),
    tomorrowAction: plainAction('tomorrow', tomorrow),
    pickAction: plainAction('pick', tomorrow),
  };
}

export type RowWords = ReturnType<typeof rowWords>;
