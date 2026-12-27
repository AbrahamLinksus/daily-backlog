/** What Today shows, and what its taps do. The rules are the domain's and the services'. */
import { useRef } from 'react';

import { characterView } from '../../domain/character';
import type { Day } from '../../domain/dates';
import { leftOver, tasksOn } from '../../domain/rank';
import type { CharacterView, Task } from '../../domain/task';
import { IGNORED } from '../components/useOnce';
import { useAction } from '../hooks/useAction';
import { useNow } from '../hooks/useNow';
import { useSetting } from '../hooks/useSetting';
import { useTasks } from '../hooks/useTasks';
import { useNav } from '../nav/NavContext';
import { useServices } from '../services';
import { useTapGuard } from './useTapGuard';

export function useToday() {
  const tasks = useTasks();
  const now = useNow();
  const gaveUpOn = useSetting('gaveUpOn');
  const packId = useSetting('selectedPackId');
  const rows = tasksOn(tasks, now.day);
  const view = characterView(rows, gaveUpOn === now.day, now);
  const earlier = leftOver(tasks, now.day).length;
  // Until the flag is read, neither the character nor the line: both could be replaced at once.
  const read = gaveUpOn !== undefined;
  return { now, rows, view, earlier, read, packId: read ? packId : undefined };
}

/** What stands in the card above the rows: tasks left over, and the line about an empty Notion. */
interface Above {
  earlier: number;
  asked: boolean;
}

/** What sets the height of the header, and what stands where in the list. */
const placesOf = (rows: Task[], view: CharacterView, above: Above): string =>
  JSON.stringify([
    view.line,
    view.done === view.total,
    view.state === 'given_up',
    above.earlier > 0,
    above.asked,
    rows.map((t) => t.id),
  ]);

export function useTodayActions(rows: Task[], view: CharacterView, above: Above) {
  const { actions } = useServices();
  const run = useAction();
  const nav = useNav();
  const guard = useTapGuard(placesOf(rows, view, above));
  /** The last task ticked here, which may be unticked at once. */
  const ticked = useRef<string | null>(null);
  return {
    toggle: (task: Task) => {
      const undo = task.done && task.id === ticked.current;
      if (!(undo ? guard.allowsUndo(task.id) : guard.allows(task.id))) return IGNORED;
      ticked.current = task.done ? null : task.id;
      return guard.hold(
        task.id,
        run(() => actions.setDone(task.id, !task.done)),
      );
    },
    open: (id: string) => {
      if (!guard.allows(id)) return IGNORED;
      nav.open({ k: 'task', id });
      return undefined;
    },
    callItADay: () => run(() => actions.callItADay()),
    keepGoing: () => run(() => actions.keepGoing()),
    settings: () => nav.open({ k: 'settings' }),
    backlog: () => nav.go('backlog'),
    /** Opened in the app, the review covers open tasks up to today (LLD §9.5). */
    review: (upTo: Day) => nav.open({ k: 'review', upTo }),
  };
}
