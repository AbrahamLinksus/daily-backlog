import { useEffect, useRef } from 'react';

type Timer = ReturnType<typeof setTimeout>;

/**
 * Calls `drop` for each id `ms` after it joined `ids`, however the others come and go. Ids that
 * join together share one timer and are dropped in one go, also thousands of them.
 */
export function useExpiring(
  ids: ReadonlySet<string>,
  ms: number,
  drop: (gone: ReadonlySet<string>) => void,
) {
  const due = useRef(new Map<string, Timer>());
  const timers = useRef(new Set<Timer>());
  useEffect(() => {
    for (const id of due.current.keys()) {
      if (!ids.has(id)) due.current.delete(id);
    }
    const joined = [...ids].filter((id) => !due.current.has(id));
    if (joined.length === 0) return;
    const timer: Timer = setTimeout(() => {
      timers.current.delete(timer);
      // Not those that left and came back, which have a newer timer.
      drop(new Set(joined.filter((id) => due.current.get(id) === timer)));
    }, ms);
    timers.current.add(timer);
    joined.forEach((id) => due.current.set(id, timer));
  }, [ids, ms, drop]);
  useEffect(() => {
    const running = timers.current;
    const waiting = due.current;
    return () => {
      running.forEach((timer) => clearTimeout(timer));
      running.clear();
      waiting.clear();
    };
  }, []);
}
