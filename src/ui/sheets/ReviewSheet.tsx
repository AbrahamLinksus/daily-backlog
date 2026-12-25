/**
 * The evening review: one unfinished task at a time, up to the review's own day, then tomorrow's
 * plan (SPEC F-5, LLD §9.5). Each choice is saved as it is made, so closing halfway keeps it.
 */
import { useEffect, useState } from 'react';

import { leftoversUpTo } from '../../domain/rank';
import { useTasks } from '../hooks/useTasks';
import { useNav } from '../nav/NavContext';
import type { Sheet } from '../nav/navReducer';
import { PlanSheet } from './PlanSheet';
import { ReviewTask } from './review/ReviewTask';

export function ReviewSheet({ sheet }: { sheet: Extract<Sheet, { k: 'review' }> }) {
  const left = leftoversUpTo(useTasks(), sheet.upTo);
  const task = left[0];
  const nav = useNav();
  const [first] = useState(task?.id);
  // Another task is up, by a choice made here or a change made elsewhere. The sheet is put up anew:
  // it starts from its top, a screen reader is at its heading, and for a double tap's time nothing
  // on it answers, so that the second tap never decides the next task.
  const moved = task?.id !== first;
  useEffect(() => {
    if (moved) nav.replace({ k: 'review', upTo: sheet.upTo });
  }, [moved, nav, sheet.upTo]);

  if (moved) return null;
  return task ? <ReviewTask left={left.length} task={task} /> : <PlanSheet />;
}
