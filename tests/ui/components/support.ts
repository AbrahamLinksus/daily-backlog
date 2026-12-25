import { jest } from '@jest/globals';
import { act, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

import { motion } from '../reanimatedMock';

/** The phone's setting, as the live hook reads it, agrees with the Reanimated stand-in. */
export const followMotion = () =>
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockImplementation(async () => motion.reduced);

export const styleOf = (testID: string) =>
  StyleSheet.flatten(
    screen.getByTestId(testID, { includeHiddenElements: true }).props.style,
  ) as ViewStyle & TextStyle;

export const touch = (x: number, y: number) => ({
  nativeEvent: { locationX: x, locationY: y },
});

/** With jest's fake timers. */
export const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
