/**
 * Stands in for Reanimated, whose own mock does not load under the Android preset. Styles are worked
 * out at each render, and a scroll event runs the reactions, so a state change draws the new frame.
 */
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

export const motion = { reduced: false };

type Reaction = (now: unknown, before: unknown) => void;
let reaction: { read: () => unknown; react: Reaction; last: unknown } | null = null;

/** Call before each test, so that none starts from another's scroll. */
export function resetMotion(): void {
  motion.reduced = false;
  reaction = null;
}

type ScrollEvent = { nativeEvent: { contentOffset: { y: number } } };

export const reanimated = {
  __esModule: true,
  default: { View, ScrollView },
  useReducedMotion: () => motion.reduced,
  useSharedValue: <T>(initial: T) => useState(() => ({ value: initial }))[0],
  useAnimatedStyle: <T>(style: () => T) => style(),
  useAnimatedScrollHandler:
    (handler: (event: ScrollEvent['nativeEvent']) => void) => (event: ScrollEvent) => {
      handler(event.nativeEvent);
      if (!reaction) return;
      const next = reaction.read();
      reaction.react(next, reaction.last);
      reaction.last = next;
    },
  useAnimatedReaction: (read: () => unknown, react: Reaction) => {
    reaction = { read, react, last: reaction ? reaction.last : read() };
  },
};

export const worklets = {
  scheduleOnRN: <A extends unknown[]>(run: (...args: A) => void, ...args: A) => run(...args),
};
