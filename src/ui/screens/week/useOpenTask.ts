/** Opens a task. The same function for the screen's whole life, so that rows stay still. */
import { useCallback, useEffect, useRef } from 'react';

import { useNav } from '../../nav/NavContext';

export function useOpenTask(): (id: string) => void {
  const nav = useNav();
  // `nav` is new after each move; the rows must not be.
  const latest = useRef(nav);
  useEffect(() => {
    latest.current = nav;
  });
  return useCallback((id: string) => latest.current.open({ k: 'task', id }), []);
}
