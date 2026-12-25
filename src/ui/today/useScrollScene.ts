import { useState } from 'react';
import {
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useLiveReducedMotion } from '../hooks/useLiveReducedMotion';

import {
  bigOpacity,
  characterStyle,
  glowStyle,
  headerShift,
  progress,
  smallOpacity,
  solidOpacity,
  tappable,
  type Scene,
} from './scrollEffect';

type Size = { width: number; height: number };

/** The scroll position and every style that follows it. All of it runs on the UI thread. */
export function useScrollScene(scene: Scene | null, glow: Size) {
  const y = useSharedValue(0);
  const reduced = useLiveReducedMotion();
  const [headerTaps, setHeaderTaps] = useState(true);
  const travel = scene?.travel ?? 0;

  const onScroll = useAnimatedScrollHandler((event) => {
    y.value = event.contentOffset.y;
  });
  useAnimatedReaction(
    () => tappable(progress(y.value, travel)),
    (now, before) => {
      if (now !== before) scheduleOnRN(setHeaderTaps, now);
    },
    [travel],
  );

  const character = useAnimatedStyle(() =>
    scene ? characterStyle(scene, y.value, reduced) : { transform: [] },
  );
  const oval = useAnimatedStyle(() =>
    scene ? glowStyle(scene, y.value, glow) : { transform: [] },
  );
  const solid = useAnimatedStyle(() => ({
    opacity: solidOpacity(progress(y.value, travel), reduced),
  }));
  const pinned = useAnimatedStyle(() => ({
    transform: [{ translateY: scene ? headerShift(y.value, scene.helloH, scene.floor) : y.value }],
  }));
  const big = useAnimatedStyle(() => ({ opacity: bigOpacity(progress(y.value, travel)) }));
  const small = useAnimatedStyle(() => ({ opacity: smallOpacity(progress(y.value, travel)) }));

  return { onScroll, reduced, headerTaps, styles: { character, oval, solid, pinned, big, small } };
}

export type ScrollStyles = ReturnType<typeof useScrollScene>['styles'];
