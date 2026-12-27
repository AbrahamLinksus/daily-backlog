/**
 * Puts the screen reader on a state's name when its picture question is answered, as the focused
 * button is about to go. It is timed from the answer, not from the save: a slow one must not pull
 * the focus back from wherever the owner has moved it meanwhile.
 */
import { useMemo, useRef, type RefObject } from 'react';
import { AccessibilityInfo, type HostInstance } from 'react-native';

import { DOUBLE_TAP_MS } from '../../components/useOnce';

export function focusOn(on: HostInstance | null): void {
  if (on) AccessibilityInfo.sendAccessibilityEvent(on, 'focus');
}

export function useFocusBack(to: RefObject<HostInstance | null>) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  return useMemo(() => {
    /** A new question takes the focus itself. */
    const stay = () => clearTimeout(timer.current);
    /** After a moment, in which Android puts the focus back where it was before the picker. */
    const back = () => {
      stay();
      // A sheet that has gone meanwhile has no name left to go to.
      timer.current = setTimeout(() => focusOn(to.current), DOUBLE_TAP_MS);
    };
    return { back, stay };
  }, [to]);
}
