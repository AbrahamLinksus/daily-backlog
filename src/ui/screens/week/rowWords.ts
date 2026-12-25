/** A task as the words of its row. All plain values, so that an unchanged row is not redrawn. */
import type { Now } from '../../../domain/dates';
import { isLate } from '../../../domain/day';
import { plainAction } from '../../../domain/labels';
import type { Task } from '../../../domain/task';
import { dueText, taskMetaText, weekText } from '../../../domain/text';

export function rowWords(task: Task, now: Now, later: boolean) {
  const due = dueText(task, now.day);
  return {
    id: task.id,
    title: task.title,
    done: task.done,
    /** The strike through a finished title, said aloud. */
    doneWord: task.done ? plainAction('done', now.day) : null,
    date: later && task.day !== null ? weekText.laterDate(task.day, now.day) : null,
    time: task.time === null ? null : taskMetaText.time(task.time, isLate(task, now)),
    due: due?.text ?? null,
    dueHot: due?.hot ?? false,
  };
}

export type RowWords = ReturnType<typeof rowWords>;
