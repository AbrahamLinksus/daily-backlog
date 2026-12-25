/** What the phone tells a running app: links, the back button, returning to it, motion setting. */
import { jest } from '@jest/globals';
import { act } from '@testing-library/react-native';
import {
  AccessibilityInfo,
  AppState,
  BackHandler,
  Linking,
  type AppStateStatus,
} from 'react-native';

import { motion } from '../reanimatedMock';

/** A set of listeners that hands each one out with its `remove`. */
function listenersOf<T>() {
  const set = new Set<T>();
  const add = (listener: T) => {
    set.add(listener);
    return { remove: () => void set.delete(listener) } as never;
  };
  return { set, add };
}

/** The motion setting as the test has it, and no longer toasts than usual. */
function answerSettings() {
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockImplementation(async () => motion.reduced);
  jest.spyOn(AccessibilityInfo, 'getRecommendedTimeoutMillis').mockImplementation(async (ms) => ms);
}

/** Call in `beforeEach`. Only listeners that have not been removed are told. */
export function fakePhone(startLink: string | null = null) {
  const links = listenersOf<(event: { url: string }) => void>();
  const back = listenersOf<(event: never) => unknown>();
  const states = listenersOf<(state: AppStateStatus) => void>();
  const motions = listenersOf<(reduced: boolean) => void>();

  jest.spyOn(Linking, 'getInitialURL').mockImplementation(async () => startLink);
  jest.spyOn(Linking, 'addEventListener').mockImplementation((_, listener) => links.add(listener));
  jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_, listener) => back.add(listener));
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_, listener) => states.add(listener));
  jest
    .spyOn(AccessibilityInfo, 'addEventListener')
    .mockImplementation((_, listener) =>
      motions.add(listener as unknown as (reduced: boolean) => void),
    );
  answerSettings();

  return {
    motions: motions.set,
    states: states.set,
    open: (url: string) => act(async () => links.set.forEach((listener) => listener({ url }))),
    /** False when nothing in the app took it: Android then leaves the app. */
    back: async () => {
      let taken = false;
      await act(async () =>
        back.set.forEach((listener) => (taken = Boolean(listener(undefined as never)) || taken)),
      );
      return taken;
    },
    appState: (state: AppStateStatus) =>
      act(async () => states.set.forEach((listener) => listener(state))),
  };
}
