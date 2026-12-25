import { useContext, useEffect, useRef } from 'react';
import { AccessibilityInfo, type HostInstance } from 'react-native';

import { SheetOnTop } from './SheetContext';

/**
 * Puts the screen reader on a sheet's heading, also when the sheet above closes and this one shows
 * again. For the `ref` of the heading; `SheetFrame` does this itself.
 */
export function useHeadingFocus() {
  const onTop = useContext(SheetOnTop);
  const heading = useRef<HostInstance>(null);
  useEffect(() => {
    if (onTop && heading.current) {
      AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
    }
  }, [onTop]);
  return heading;
}
