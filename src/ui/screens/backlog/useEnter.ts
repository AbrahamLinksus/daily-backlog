/** The prototype's fade when a tab is shown. Not when the panels stand side by side. */
import { useEffect } from 'react';
import { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { useLiveReducedMotion } from '../../hooks/useLiveReducedMotion';
import { durations, timing } from '../../theme/motion';

export function useEnter(wide: boolean) {
  const still = useLiveReducedMotion() || wide;
  const shown = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    shown.value = still ? 1 : timing(1, durations.switch);
  }, [still, shown]);
  return useAnimatedStyle(() => ({ opacity: shown.value }));
}
