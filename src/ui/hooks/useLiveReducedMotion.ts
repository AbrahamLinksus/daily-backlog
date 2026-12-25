import { useEffect, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

/**
 * Reanimated only knows the setting as it was at app start. This follows it while the app runs, and
 * reads it again on each return, as it is usually changed in Android's settings.
 */
export function useLiveReducedMotion(): boolean {
  const atStart = useReducedMotion();
  const [reduced, setReduced] = useState(atStart);

  useEffect(() => {
    const read = () =>
      // An unreadable setting leaves the last known one.
      void AccessibilityInfo.isReduceMotionEnabled().then(setReduced, () => undefined);
    const changed = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    const returned = AppState.addEventListener('change', (state) => {
      if (state === 'active') read();
    });
    read();
    return () => {
      changed.remove();
      returned.remove();
    };
  }, []);

  return reduced;
}
