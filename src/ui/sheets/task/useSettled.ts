import { useCallback, useContext, useEffect, useRef } from 'react';

import { DOUBLE_TAP_MS } from '../../components/useOnce';
import { SheetOnTop } from '../SheetContext';

/**
 * False for a double tap's time after the sheet appears or comes back to the top, so that the
 * second tap of the one that brought it up presses nothing on it.
 */
export function useSettled(): () => boolean {
  const onTop = useContext(SheetOnTop);
  const settled = useRef(false);
  useEffect(() => {
    settled.current = false;
    if (!onTop) return undefined;
    const timer = setTimeout(() => (settled.current = true), DOUBLE_TAP_MS);
    return () => clearTimeout(timer);
  }, [onTop]);
  return useCallback(() => settled.current, []);
}
