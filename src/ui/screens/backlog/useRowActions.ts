/** What a backlog row can do. The same object for the screen's whole life, so rows stay still. */
import { useEffect, useMemo, useRef } from 'react';

import type { Task } from '../../../domain/task';
import { IGNORED } from '../../components/useOnce';
import { useAction } from '../../hooks/useAction';
import { useNav } from '../../nav/NavContext';
import type { Sheet } from '../../nav/navReducer';
import { useServices } from '../../services';
import { useTapGuard } from './useTapGuard';

/** `IGNORED` for a tap the guard stops. */
type Answer = Promise<unknown> | void;

export interface RowActions {
  add: () => Answer;
  open: (id: string) => Answer;
  setDone: (id: string, done: boolean) => Answer;
  snooze: (id: string) => Answer;
  toTomorrow: (id: string) => Answer;
  pickDay: (id: string) => Answer;
}

export function useRowActions(rows: Task[], leaving: ReadonlySet<string>): RowActions {
  const { actions } = useServices();
  const run = useAction();
  const guard = useTapGuard(rows, leaving);
  const nav = useNav();
  // `nav` is new after each move; the rows must not be.
  const latest = useRef(nav);
  useEffect(() => {
    latest.current = nav;
  });
  return useMemo(() => {
    const show = (sheet: Sheet, id?: string): Answer => {
      if (!guard.allows(id)) return IGNORED;
      latest.current.open(sheet);
    };
    const change = (id: string, call: Parameters<typeof run>[0], leaves?: boolean): Answer =>
      guard.allows(id) ? guard.hold(id, run(call), leaves) : IGNORED;
    const undo = (id: string): Answer =>
      guard.allowsUndo(id)
        ? guard.hold(
            id,
            run(() => actions.setDone(id, false)),
          )
        : IGNORED;
    return {
      add: () => show({ k: 'add' }),
      open: (id) => show({ k: 'task', id }, id),
      setDone: (id, done) => (done ? change(id, () => actions.setDone(id, true), true) : undo(id)),
      snooze: (id) => change(id, () => actions.snooze(id)),
      toTomorrow: (id) => change(id, () => actions.toTomorrow(id), true),
      pickDay: (id) => show({ k: 'pick', id }, id),
    };
  }, [actions, run, guard]);
}
