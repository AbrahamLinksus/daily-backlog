/** The rows of the backlog: the ranked tasks, ones just finished, and ones just arrived. */
import { useCallback, useMemo, useState } from 'react';

import { backlogOf } from '../../../domain/rank';
import type { Task } from '../../../domain/task';
import { useTasks } from '../../hooks/useTasks';
import { durations } from '../../theme/motion';
import { useExpiring } from './useExpiring';

/** How long a finished task stays, so that its tick and line are seen. */
export const LEAVING_MS = 700;

const NONE: ReadonlySet<string> = new Set();

interface Seen {
  tasks: Task[];
  /** The ids on the list that are still to do. */
  open: ReadonlySet<string>;
  /** Finished while on the list, and not gone yet. */
  leaving: ReadonlySet<string>;
  /** Just come onto the list, for as long as the slide takes. */
  fresh: ReadonlySet<string>;
}

/** Unranked: only which tasks they are. */
const openIds = (tasks: Task[]): ReadonlySet<string> =>
  new Set(tasks.filter((t) => t.day === null && !t.done).map((t) => t.id));

/** `next`, or `last` itself when nothing changed, so that no timer or row starts anew. */
const kept = (last: ReadonlySet<string>, next: string[]): ReadonlySet<string> =>
  next.length === last.size && next.every((id) => last.has(id)) ? last : new Set(next);

function follow(last: Seen, tasks: Task[]): Seen {
  const open = openIds(tasks);
  const finished = tasks.filter(
    (t) => t.done && t.day === null && (last.open.has(t.id) || last.leaving.has(t.id)),
  );
  const fresh = [...open].filter((id) => last.fresh.has(id) || !last.open.has(id));
  return {
    tasks,
    open,
    leaving: kept(
      last.leaving,
      finished.map((t) => t.id),
    ),
    fresh: kept(last.fresh, fresh),
  };
}

const without = (ids: ReadonlySet<string>, gone: ReadonlySet<string>): ReadonlySet<string> =>
  kept(
    ids,
    [...ids].filter((id) => !gone.has(id)),
  );

function useSeen(tasks: Task[]) {
  const [seen, setSeen] = useState<Seen>(() => ({
    tasks,
    open: openIds(tasks),
    leaving: NONE,
    fresh: NONE,
  }));
  // Worked out while drawing, so that a finished task is never missing for a frame.
  if (seen.tasks !== tasks) setSeen(follow(seen, tasks));
  const gone = useCallback(
    (ids: ReadonlySet<string>) =>
      setSeen((now) => ({ ...now, leaving: without(now.leaving, ids) })),
    [],
  );
  const settled = useCallback(
    (ids: ReadonlySet<string>) => setSeen((now) => ({ ...now, fresh: without(now.fresh, ids) })),
    [],
  );
  useExpiring(seen.leaving, LEAVING_MS, gone);
  useExpiring(seen.fresh, durations.enter, settled);
  return seen;
}

export function useBacklogList() {
  const tasks = useTasks();
  const { leaving, fresh } = useSeen(tasks);
  // A leaving task keeps its place, so it is ranked as if it were still open.
  const rows = useMemo(
    () => backlogOf(tasks.map((t) => (leaving.has(t.id) ? { ...t, done: false } : t))),
    [tasks, leaving],
  );
  return { rows, leaving, fresh, count: rows.length - leaving.size };
}
