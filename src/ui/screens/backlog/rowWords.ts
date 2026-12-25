/** A task as the words of its row. All plain values, so that an unchanged row is not redrawn. */
import { addDays, clockAt, type Day, type Now } from '../../../domain/dates';
import { labelsFor, plainAction } from '../../../domain/labels';
import type { Task } from '../../../domain/task';
import { dueText, taskMetaText } from '../../../domain/text';

export function rowWords(task: Task, now: Now) {
  const due = dueText(task, now.day);
  const reminds = task.snoozedUntil !== null && task.snoozedUntil > now.ms;
  const puns = labelsFor(task);
  const tomorrow: Day = addDays(now.day, 1);
  return {
    id: task.id,
    title: task.title,
    due: due?.text ?? null,
    dueHot: due?.hot ?? false,
    reminder: reminds ? taskMetaText.reminderAt(clockAt(task.snoozedUntil ?? 0)) : null,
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
