/**
 * One guard for the whole list (LLD §9.5: a double tap acts once). Each button guards only itself,
 * but a row that leaves puts another row's buttons under the same finger.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';

import type { Task } from '../../../domain/task';
import { DOUBLE_TAP_MS } from '../../components/useOnce';

export interface TapGuard {
  /** False just after a row has left, and while the row's own change is on its way to the list. */
  allows: (id?: string) => boolean;
  /** An undo moves nothing under the finger, so only a save of its own row stops it. */
  allowsUndo: (id: string) => boolean;
  /**
   * Holds the row until its change is saved. With `leaves`, a saved row is held on until the list
   * has been read again.
   */
  hold: (id: string, change: Promise<boolean>, leaves?: boolean) => Promise<unknown>;
}

/** True for a moment after any of the rows has gone. */
function useJustLeft(rows: Task[]) {
  const moving = useRef(false);
  const shown = useRef(rows);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Before the new places can be touched.
  useLayoutEffect(() => {
    const here = new Set(rows.map((t) => t.id));
    const left = shown.current.some((t) => !here.has(t.id));
    shown.current = rows;
    if (!left) return;
    moving.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      moving.current = false;
    }, DOUBLE_TAP_MS);
  }, [rows]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return moving;
}

/** The rows as last drawn, and those saved as gone that are still drawn as open. */
function useUnread(rows: Task[], leaving: ReadonlySet<string>) {
  const listed = useRef({ rows, leaving });
  const unread = useRef(new Set<string>());
  useLayoutEffect(() => {
    listed.current = { rows, leaving };
    unread.current.clear();
  }, [rows, leaving]);
  return useMemo(
    () => ({
      has: (id: string) => unread.current.has(id),
      delete: (id: string) => unread.current.delete(id),
      /** The list may have been read again before the save answered. */
      add: (id: string) => {
        const { rows, leaving } = listed.current;
        if (!leaving.has(id) && rows.some((t) => t.id === id)) unread.current.add(id);
      },
    }),
    [],
  );
}

export function useTapGuard(rows: Task[], leaving: ReadonlySet<string>): TapGuard {
  const moving = useJustLeft(rows);
  const unread = useUnread(rows, leaving);
  const saving = useRef(new Set<string>());
  return useMemo(
    () => ({
      allows: (id) =>
        !moving.current && (id === undefined || !(saving.current.has(id) || unread.has(id))),
      allowsUndo: (id) => !saving.current.has(id),
      hold: (id, change, leaves = false) => {
        saving.current.add(id);
        unread.delete(id);
        return change.then((saved) => {
          saving.current.delete(id);
          if (saved && leaves) unread.add(id);
        });
      },
    }),
    [moving, unread],
  );
}
