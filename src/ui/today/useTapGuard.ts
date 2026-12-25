/**
 * One guard for the whole list (LLD §9.5: a double tap acts once). A finished row moves down, or the
 * header above the list changes height, and another row's tick comes under the same finger.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';

import { DOUBLE_TAP_MS } from '../components/useOnce';

export interface TapGuard {
  /** False just after rows have moved, and while the row's own change is being saved. */
  allows: (id: string) => boolean;
  /** An undo of the owner's own tick is stopped only by a save of its row. */
  allowsUndo: (id: string) => boolean;
  /** Holds the row until its change is saved, or has failed. */
  hold: (id: string, change: Promise<unknown>) => Promise<unknown>;
}

/** `places` says what decides where the rows stand: any change of it may move one. */
export function useTapGuard(places: string): TapGuard {
  const moving = useRef(false);
  const shown = useRef(places);
  const held = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Before the new places can be touched.
  useLayoutEffect(() => {
    if (shown.current === places) return;
    shown.current = places;
    moving.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      moving.current = false;
    }, DOUBLE_TAP_MS);
  }, [places]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return useMemo(
    () => ({
      allows: (id) => !moving.current && !held.current.has(id),
      allowsUndo: (id) => !held.current.has(id),
      hold: (id, change) => {
        held.current.add(id);
        return change.finally(() => held.current.delete(id));
      },
    }),
    [],
  );
}
