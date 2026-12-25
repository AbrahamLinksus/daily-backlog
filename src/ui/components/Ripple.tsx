import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { durations, easeOutSoft, timing } from '../theme/motion';

export interface RippleSpot {
  /** Changes with each press, so that each starts a new ripple. */
  id: number;
  x: number;
  y: number;
  size: number;
}

const START_OPACITY = 0.25;

/** A circle that grows from the finger and fades. */
export function Ripple({ spot, color }: { spot: RippleSpot; color: string }) {
  const grown = useSharedValue(0);
  useEffect(() => {
    grown.value = timing(1, durations.ripple, easeOutSoft);
  }, [grown]);
  const moving = useAnimatedStyle(() => ({
    opacity: START_OPACITY * (1 - grown.value),
    transform: [{ scale: grown.value }],
  }));
  const { x, y, size } = spot;
  const place = {
    left: x - size / 2,
    top: y - size / 2,
    width: size,
    height: size,
    borderRadius: size / 2,
    backgroundColor: color,
  };
  return <Animated.View style={[styles.circle, place, moving]} testID="ripple" />;
}

const styles = StyleSheet.create({ circle: { position: 'absolute' } });
