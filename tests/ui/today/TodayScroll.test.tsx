import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';

import { motion, resetMotion } from '../reanimatedMock';
import { styleOf } from '../components/support';
import { day, draw, layout, scrollTo, show, todayServices } from './harness';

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

describe('TodayScreen measured', () => {
  it('TodayScreen before it is measured shows the rows on a solid card, no character', async () => {
    await draw(todayServices(day(0, 2)));

    expect(screen.getByText('Task 1')).toBeTruthy();
    expect(screen.queryByTestId('character', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('see-through')).toBeNull();
  });

  it('TodayScreen draws the character behind a see-through card, as one named image', async () => {
    await show();

    expect(styleOf('character').width).toBeGreaterThan(0);
    expect(screen.getByRole('image', { name: 'The Crew' })).toBeTruthy();
    expect(screen.getByTestId('character').props.pointerEvents).toBe('none');
    expect(JSON.stringify(styleOf('see-through'))).toContain('radial-gradient(ellipse');
    expect(styleOf('task-card').marginHorizontal).toBe(20);
  });

  it('TodayScreen with one task keeps the card tall enough to finish the slide', async () => {
    await show(todayServices(day(0, 1)));

    expect(styleOf('task-card').minHeight).toBe(760 - 68 - 16);
  });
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
    await show(todayServices(), 800, 261);

    await scrollTo(100);
    expect(styleOf('header-block').transform).toEqual([{ translateY: 0 }]);
    await scrollTo(200);

    expect(styleOf('header-block').transform).toEqual([{ translateY: 200 - (420 - 261) }]);
  });

  it('TodayScreen resized while scrolled keeps the scroll position', async () => {
    await show();
    await scrollTo(200);

    await fireEvent(screen.getByTestId('today-panel'), 'layout', layout(700, 600));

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
  it('TodayScreen from 1200 wide keeps the wide side gap', async () => {
    mockWindow = { width: 1200, height: 800, scale: 1, fontScale: 1 };

    await show(todayServices(), 492, 750);

    expect(styleOf('task-card').marginHorizontal).toBeCloseTo(44.28);
  });
});

describe('TodayScreen with large text', () => {
  const room = () => [
    styleOf('header-status').flexDirection,
    styleOf('header-status').paddingBottom,
    styleOf('small-header').paddingTop,
  ];

  it.each([
    [1, ['row', 8, 12]],
    [2, ['column', 16, 4]],
  ])('TodayScreen at text size %s leaves its words clear of the card', async (fontScale, want) => {
    mockWindow = { width: 320, height: 700, scale: 2, fontScale };

    await show(todayServices(day(3, 4)), 320, 600);

    expect(room()).toEqual(want);
  });
});
