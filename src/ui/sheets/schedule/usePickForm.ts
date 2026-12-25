/** The day and time of one task, and scheduling it (SPEC US-04). */
import { useState } from 'react';

import { addDays, type Day } from '../../../domain/dates';
import type { Task } from '../../../domain/task';
import { useAction } from '../../hooks/useAction';
import { useTasks } from '../../hooks/useTasks';
import { useNav } from '../../nav/NavContext';
import { useServices } from '../../services';
import { useSaving } from '../useSaving';
import { useUnsaved } from '../useUnsaved';
import { useWhen, type When } from './useWhen';

/**
 * The task's own day and time. A day that has passed is not offered again. The review asks where
 * the task goes, so it starts with no day (prototype); the time is kept, and shows with a day.
 */
function startFrom(task: Task, today: Day, inReview: boolean): When {
  if (inReview) return { day: null, time: task.time, later: false };
  const day = task.day !== null && task.day >= today ? task.day : null;
  return { day, time: task.time, later: day !== null && day > addDays(today, 6) };
}

export function usePickForm(task: Task, inReview = false) {
  const { actions, clock } = useServices();
  const run = useAction();
  const nav = useNav();
  const tasks = useTasks();
  const [start] = useState(() => startFrom(task, clock.now().day, inReview));
  const choice = useWhen(start);
  useUnsaved(choice.day !== start.day || choice.time !== start.time);
  const [saving, setSaving] = useState(false);
  useSaving(saving);
  // The task does not count against itself.
  const others = tasks.filter((t) => t.id !== task.id);

  const schedule = async (anyway = false) => {
    const { day, time } = choice;
    // A day the task is already on is not made any fuller.
    if (day === null || !choice.allows(day === task.day ? [] : others, anyway)) return;
    setSaving(true);
    const saved = await run(() => actions.schedule(task.id, day, time));
    setSaving(false);
    if (saved) nav.close();
  };

  return { tasks, others, choice, schedule };
}
