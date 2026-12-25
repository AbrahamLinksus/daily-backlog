import { useCallback, useEffect, useRef, useState } from 'react';

export type Loaded<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; value: T };

/**
 * Reads on mount and on each `reload`. A reload keeps the old value on screen until the new one
 * arrives, and only the latest read counts. `read` must keep its identity between renders.
 */
export function useLoad<T>(read: () => T | Promise<T>) {
  const [state, setState] = useState<Loaded<T>>({ status: 'loading' });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const turn = (latest.current += 1);
    let next: Loaded<T>;
    try {
      next = { status: 'ready', value: await read() };
    } catch {
      next = { status: 'error' };
    }
    if (turn === latest.current) setState(next);
  }, [read]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { state, reload };
}
