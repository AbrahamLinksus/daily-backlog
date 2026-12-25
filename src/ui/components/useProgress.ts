import { useEffect } from 'react';
import { useSharedValue } from 'react-native-reanimated';

import { useLiveReducedMotion } from '../hooks/useLiveReducedMotion';
import { timing } from '../theme/motion';

/** 0 while off and 1 while on. A change animates, except with reduced motion or on first draw. */
export function useProgress(on: boolean, duration: number) {
  const reduced = useLiveReducedMotion();
  const progress = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    const to = on ? 1 : 0;
    progress.value = reduced ? to : timing(to, duration);
  }, [on, reduced, duration, progress]);
  return progress;
}
