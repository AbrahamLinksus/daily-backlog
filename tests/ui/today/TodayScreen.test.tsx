import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  AccessibilityInfo,
  AppState,
  StyleSheet,
  type AppStateStatus,
  type ViewStyle,
} from 'react-native';

import { STAND_INS, type Shape } from '../../../src/ui/today/standInArt';
import { TodayScreen } from '../../../src/ui/today/TodayScreen';
import { motion, resetMotion } from '../reanimatedMock';

type Mocks = typeof import('../reanimatedMock');

let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('../reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

/** What the phone's "remove animations" setting tells the app. */
const motionListeners: ((reduced: boolean) => void)[] = [];
const returnListeners: ((state: AppStateStatus) => void)[] = [];

beforeEach(() => {
  motionListeners.length = 0;
  returnListeners.length = 0;
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockImplementation(async () => motion.reduced);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_type, listener) => {
    motionListeners.push(listener as unknown as (reduced: boolean) => void);
    return { remove: () => undefined } as ReturnType<typeof AccessibilityInfo.addEventListener>;
  });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    returnListeners.push(listener);
    return { remove: () => undefined };
  });
  resetMotion();
  mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
});

const layout = (width: number, height: number) => ({
  nativeEvent: { layout: { x: 0, y: 0, width, height } },
});

async function show(width = 390, height = 760) {
  await render(<TodayScreen />);
  await fireEvent(screen.getByTestId('today-panel'), 'layout', layout(width, height));
  await fireEvent(screen.getByTestId('header-block'), 'layout', layout(width, 420));
}

const styleOf = (testID: string) =>
  StyleSheet.flatten(
    screen.getByTestId(testID, { includeHiddenElements: true }).props.style,
  ) as ViewStyle;
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));

describe('TodayScreen', () => {
  it('TodayScreen before it is measured shows the rows on a solid card, no character', async () => {
    await render(<TodayScreen />);

    expect(screen.getByText('Water the plants')).toBeTruthy();
    expect(screen.queryByTestId('character', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('see-through')).toBeNull();
  });

  it('TodayScreen draws the character behind a see-through card with the four layers', async () => {
    await show();

    expect(styleOf('character').width).toBeGreaterThan(0);
    for (const layer of ['back', 'white', 'pupil', 'front']) {
      expect(screen.getByTestId(`stand-in-${layer}`, { includeHiddenElements: true })).toBeTruthy();
    }
    expect(screen.getByTestId('see-through').props.style).toBeTruthy();
    expect(JSON.stringify(styleOf('see-through'))).toContain('radial-gradient(ellipse');
    expect(styleOf('task-card').marginHorizontal).toBe(20);
  });
});

describe('TodayScreen trial switches', () => {
  it('TodayScreen with one row keeps the card tall enough to finish the slide', async () => {
    await show();

    await press('trial-rows');

    expect(screen.getAllByTestId(/^sample-/)).toHaveLength(1);
    expect(styleOf('task-card').minHeight).toBe(760 - 68 - 16);
  });

  it('TodayScreen goes through the wide, square and tall stand-ins', async () => {
    await show();
    const ratios: number[] = [];

    for (const label of ['Shape: wide', 'Shape: square', 'Shape: tall']) {
      expect(screen.getByText(label)).toBeTruthy();
      const { width, height } = styleOf('character') as { width: number; height: number };
      ratios.push(width / height);
      await press('trial-shape');
    }

    expect(ratios.map((r) => Math.sign(Math.round((r - 1) * 100)))).toEqual([1, 0, -1]);
    expect(screen.getByText('Shape: wide')).toBeTruthy();
  });
});

const scrollTo = (y: number) =>
  fireEvent.scroll(screen.getByTestId('today-scroll'), {
    nativeEvent: { contentOffset: { x: 0, y } },
  });
/** The travel: the header's 420 less the small header. */
const END = 420 - 68;
const frame = () => ({
  character: styleOf('character').transform,
  header: styleOf('header-block').transform,
  big: styleOf('header-words').opacity,
  small: styleOf('small-header').opacity,
  solid: styleOf('card-solid').opacity,
});

describe('TodayScreen scrolled', () => {
  it('TodayScreen scrolled to the end and back shows the first frame again', async () => {
    await show();
    await scrollTo(0);
    const start = frame();

    await scrollTo(END);
    const end = frame();
    await scrollTo(0);

    expect(start).toMatchObject({ header: [{ translateY: 0 }], big: 1, small: 0, solid: 1 });
    expect(end.header).toEqual([{ translateY: END }]);
    expect(end).toMatchObject({ big: 0, solid: 0 });
    expect(end.small).toBeCloseTo(1);
    expect(end.character).not.toEqual(start.character);
    expect(frame()).toEqual(start);
  });

  it('TodayScreen stops taking taps on the header once it has faded', async () => {
    await show();
    const taps = () => screen.getByTestId('header-words').props.pointerEvents;

    await scrollTo(END);
    expect(taps()).toBe('none');
    await scrollTo(0);

    expect(taps()).toBe('box-none');
  });
});

describe('TodayScreen with reduced motion', () => {
  it('TodayScreen with reduced motion keeps the character at the top and the card solid', async () => {
    motion.reduced = true;
    await show();
    await scrollTo(0);
    const start = frame();

    await scrollTo(END);

    expect(screen.queryByTestId('see-through')).toBeNull();
    expect(frame().character).toEqual(start.character);
    expect(frame()).toMatchObject({ big: 0, solid: 1 });
  });
});

describe('TodayScreen in a low or changing window', () => {
  it('TodayScreen with a header taller than the scroll area scrolls it before pinning', async () => {
    await show(800, 261);

    await scrollTo(100);
    expect(styleOf('header-block').transform).toEqual([{ translateY: 0 }]);
    await scrollTo(200);

    expect(styleOf('header-block').transform).toEqual([{ translateY: 200 - (420 - 261) }]);
  });

  it('TodayScreen resized while scrolled keeps the scroll position', async () => {
    await show();
    await scrollTo(200);

    await fireEvent(screen.getByTestId('today-panel'), 'layout', layout(700, 600));
    await press('trial-rows');

    expect(styleOf('header-block').transform).toEqual([{ translateY: 200 }]);
  });

  it('TodayScreen does not let Android stretch the list at its ends', async () => {
    await show();

    expect(screen.getByTestId('today-scroll').props.overScrollMode).toBe('never');
  });
});

describe('TodayScreen when the motion setting changes', () => {
  const solid = () => styleOf('card-solid').opacity;

  it('TodayScreen follows it while the app runs', async () => {
    await show();
    await scrollTo(END);

    await act(async () => motionListeners.forEach((listener) => listener(true)));
    expect([screen.queryByTestId('see-through'), solid()]).toEqual([null, 1]);
    await act(async () => motionListeners.forEach((listener) => listener(false)));

    expect(screen.getByTestId('see-through')).toBeTruthy();
    expect(solid()).toBe(0);
  });

  it('TodayScreen reads it again on return to the app', async () => {
    await show();
    motion.reduced = true;

    await act(async () => returnListeners.forEach((listener) => listener('active')));

    expect(screen.queryByTestId('see-through')).toBeNull();
  });
});

describe('TodayScreen for screen readers', () => {
  it('TodayScreen says which rows are done', async () => {
    await show();

    expect(screen.getByRole('checkbox', { name: 'Water the plants, 9:00 AM' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Pick up the parcel, 4:00 PM' })).not.toBeChecked();
  });

  it('TodayScreen names the tabs and the +', async () => {
    await show();

    expect(screen.getByRole('tab', { name: 'Today' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Week' })).not.toBeSelected();
    expect(screen.getByRole('button', { name: 'Add task' })).toBeDisabled();
  });

  it('TodayScreen offers the small header only once the big line has faded', async () => {
    await show();
    const reading = () =>
      screen.getByTestId('small-header', { includeHiddenElements: true }).props
        .importantForAccessibility;
    expect(reading()).toBe('no-hide-descendants');

    await scrollTo(END);

    expect(reading()).toBe('auto');
  });
});

describe('TodayScreen layout', () => {
  it('TodayScreen on a phone has a tab bar and one panel', async () => {
    await show();

    expect(screen.getByTestId('tab-bar')).toBeTruthy();
    expect(screen.queryByTestId('backlog-space')).toBeNull();
  });

  it('TodayScreen from 1200 wide is a panel beside two others, without tabs', async () => {
    mockWindow = { width: 1200, height: 800, scale: 1, fontScale: 1 };

    await show(492, 750);

    expect(screen.queryByTestId('tab-bar')).toBeNull();
    expect(screen.getByTestId('backlog-space')).toBeTruthy();
    expect(styleOf('task-card').marginHorizontal).toBeCloseTo(44.28);
  });
});

describe('STAND_INS', () => {
  it.each(Object.entries(STAND_INS))('the %s one touches all four edges of its box', (_, art) => {
    const shapes: Shape[] = [...art.back, ...art.white, ...art.pupil, ...art.front];

    expect(Math.min(...shapes.map((s) => s.x))).toBe(0);
    expect(Math.min(...shapes.map((s) => s.y))).toBe(0);
    expect(Math.max(...shapes.map((s) => s.x + s.w))).toBe(art.nw);
    expect(Math.max(...shapes.map((s) => s.y + s.h))).toBe(art.nh);
  });
});
