/** DESIGN.md's times and curve. Only transform and opacity are ever animated. */
import { ReduceMotion, withTiming } from 'react-native-reanimated';

export const durations = {
  press: 180,
  ripple: 500,
  pop: 320,
  draw: 220,
  switch: 220,
  enter: 350,
  toast: 280,
} as const;

/** Close to the prototype's cubic-bezier(.2,.8,.2,1). */
function easeOut(t: number): number {
  'worklet';
  return 1 - (1 - t) ** 5;
}

/** Close to CSS `ease-out`, which the prototype's ripple uses. */
export function easeOutSoft(t: number): number {
  'worklet';
  return 1 - (1 - t) ** 2;
}

/**
 * Reanimated only knows the motion setting from app start. Callers follow the live setting
 * themselves and skip the animation, so Reanimated is told never to skip it on its own.
 */
export function timing(to: number, duration: number, easing = easeOut) {
  return withTiming(to, { duration, easing, reduceMotion: ReduceMotion.Never });
}
