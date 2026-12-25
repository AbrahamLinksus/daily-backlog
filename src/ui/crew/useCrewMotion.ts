import { useEffect } from 'react';
import {
  ReduceMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { progress } from '../today/scrollEffect';
import { BLINK_MS, EASE_MS, followed, IDLE_MS, leanFor } from './motion';

export interface CrewMotion {
  /** Degrees, positive to the right. */
  lean: SharedValue<number>;
  /** How far the eyes look toward the tasks, 0 to 1. */
  look: SharedValue<number>;
  /** 0 is open, 1 is shut. */
  closed: SharedValue<number>;
  reduced: boolean;
}

/**
 * Reanimated only knows the motion setting from app start, and would skip these waits after it was
 * turned off. `reduced` follows the setting, so Reanimated is told to leave it alone.
 */
const ALWAYS = ReduceMotion.Never;
const timing = (to: number, duration: number) => {
  'worklet';
  return withTiming(to, { duration, reduceMotion: ALWAYS });
};

/** `scrolled` is called on the UI thread with each scroll position. */
export function useCrewMotion(reduced: boolean, travel: number) {
  const lean = useSharedValue(0);
  const closed = useSharedValue(0);
  const look = useSharedValue(0);
  const last = useSharedValue({ y: 0, at: 0 });

  const scrolled = (y: number) => {
    'worklet';
    const at = performance.now();
    const dy = y - last.value.y;
    const since = at - last.value.at;
    last.value = { y, at };
    // Kept under reduced motion too, so that the eyes are right once it is turned off.
    const k = progress(y, travel);
    look.value = followed(look.value, k, since);
    look.value = timing(k, EASE_MS);
    if (reduced) return;
    // Both wait anew from each event, so they only run once scrolling has stopped.
    lean.value = leanFor(dy, since);
    lean.value = withDelay(IDLE_MS, timing(0, 0), ALWAYS);
    closed.value = 0;
    const blink = withSequence(
      ALWAYS,
      timing(1, EASE_MS),
      withDelay(BLINK_MS - EASE_MS, timing(0, EASE_MS), ALWAYS),
    );
    closed.value = withDelay(IDLE_MS, blink, ALWAYS);
  };

  // A rotation or a new header height moves the character without a scroll event.
  useEffect(() => {
    look.value = timing(progress(last.value.y, travel), EASE_MS);
  }, [travel, look, last]);

  const motion: CrewMotion = { lean, look, closed, reduced };
  return { motion, scrolled };
}
