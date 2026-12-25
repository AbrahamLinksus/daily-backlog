import { useEffect, useRef, useState } from 'react';

/** Longer than Android's double-tap time. */
export const DOUBLE_TAP_MS = 400;

/**
 * Runs an action once for a quick double tap, and not again while a returned promise is pending.
 * The action reports its own errors.
 */
export function useOnce(action: () => void | Promise<unknown>) {
  const cooling = useRef(false);
  const pending = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [running, setRunning] = useState(false);
  useEffect(() => () => clearTimeout(timer.current), []);

  const run = () => {
    if (cooling.current || pending.current) return;
    cooling.current = true;
    timer.current = setTimeout(() => {
      cooling.current = false;
    }, DOUBLE_TAP_MS);
    const result = action();
    if (!(result instanceof Promise)) return;
    pending.current = true;
    setRunning(true);
    const free = () => {
      pending.current = false;
      setRunning(false);
    };
    // Both ways, so that a failure frees the control and is not passed on unhandled.
    void result.then(free, free);
  };

  return { run, running };
}
