/**
 * Stands in for Reanimated, whose own mock does not load under the Android preset. Styles are worked
 * out at each render, and a scroll event runs the reactions, so a state change draws the new frame.
 * An animation reaches each of its values by a timer, at the end of that step.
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

type Animation = { steps: { at: number; to: number }[] };

const isAnimation = (value: unknown): value is Animation =>
  typeof value === 'object' && value !== null && 'steps' in value;
const lengthOf = (animation: Animation) => animation.steps.at(-1)?.at ?? 0;
const later = (animation: Animation, ms: number): Animation => ({
  steps: animation.steps.map(({ at, to }) => ({ at: at + ms, to })),
});

/** A plain value is set at once and stops a running animation, as in Reanimated. */
function shared<T>(initial: T) {
  let current = initial;
  let timers: ReturnType<typeof setTimeout>[] = [];
  return {
    get value(): T {
      return current;
    },
    set value(next: T) {
      timers.forEach(clearTimeout);
      timers = [];
      if (!isAnimation(next)) {
        current = next;
        return;
      }
      timers = next.steps.map(({ at, to }) =>
        setTimeout(() => {
          current = to as T;
        }, at),
      );
    },
  };
}

type ScrollEvent = { nativeEvent: { contentOffset: { y: number } } };

export const reanimated = {
  __esModule: true,
  default: { View, ScrollView },
  useReducedMotion: () => motion.reduced,
  useSharedValue: <T>(initial: T) => useState(() => shared(initial))[0],
  ReduceMotion: { Never: 'never' },
  withTiming: (to: number, { duration }: { duration: number }): Animation => ({
    steps: [{ at: duration, to }],
  }),
  withDelay: (ms: number, animation: Animation) => later(animation, ms),
  withSequence: (_: unknown, ...animations: Animation[]): Animation => ({
    steps: animations.reduce<Animation['steps']>(
      (steps, next) => [...steps, ...later(next, lengthOf({ steps })).steps],
      [],
    ),
  }),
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
