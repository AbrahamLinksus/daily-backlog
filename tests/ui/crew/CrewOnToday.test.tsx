/** The Crew's eyes, lean and blink on the Today screen (LLD §9.6). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { CREW_ART } from '../../../src/ui/crew/art';
import { TodayScreen } from '../../../src/ui/today/TodayScreen';
import { motion, resetMotion } from '../reanimatedMock';

type Mocks = typeof import('../reanimatedMock');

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
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
}));

const motionListeners: ((reduced: boolean) => void)[] = [];

beforeEach(() => {
  jest.useFakeTimers();
  motionListeners.length = 0;
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockImplementation(async () => motion.reduced);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_type, listener) => {
    motionListeners.push(listener as unknown as (reduced: boolean) => void);
    return { remove: () => undefined } as ReturnType<typeof AccessibilityInfo.addEventListener>;
  });
  resetMotion();
});

afterEach(() => {
  jest.useRealTimers();
});

const layout = (height: number) => ({
  nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
});

async function show() {
  await render(<TodayScreen />);
  await fireEvent(screen.getByTestId('today-panel'), 'layout', layout(760));
  await fireEvent(screen.getByTestId('header-block'), 'layout', layout(420));
  await wait(1000);
}

/** The travel: the header's 420 less the small header. */
const END = 420 - 68;

async function wait(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
  await screen.rerender(<TodayScreen />);
}

async function scrollTo(y: number) {
  await fireEvent.scroll(screen.getByTestId('today-scroll'), {
    nativeEvent: { contentOffset: { x: 0, y } },
  });
  await screen.rerender(<TodayScreen />);
}

type Transform = Record<string, number | string>[];
const transformsOf = (testID: string) =>
  screen
    .getAllByTestId(testID)
    .map((view) => StyleSheet.flatten(view.props.style).transform as Transform);
const lean = () => transformsOf('crew-nothing_done')[0]?.[0]?.rotate;
const openness = () =>
  [...transformsOf('crew-white'), ...transformsOf('crew-pupil')].map((t) => t[2]?.scaleY);
const looks = (testID: string) =>
  transformsOf(testID).map((t) => [Number(t[0]?.translateX), Number(t[1]?.translateY)]);
const characterAt = () => transformsOf('character')[0];

const screenWidth = () =>
  StyleSheet.flatten(screen.getByTestId('crew-nothing_done').props.style).width;

describe('The Crew on Today: the eyes', () => {
  it('The Crew draws two whites and two pupils between the back and front pictures', async () => {
    await show();
    const order = screen
      .getByTestId('crew-nothing_done')
      .children.map((child) => (typeof child === 'string' ? child : child.props.testID));

    expect(order).toEqual([
      'crew-back',
      'crew-white',
      'crew-pupil',
      'crew-white',
      'crew-pupil',
      'crew-front',
    ]);
  });

  it('The Crew looks toward the tasks as the list is scrolled', async () => {
    await show();
    const unit = Number(screenWidth()) / CREW_ART.nothing_done.width;

    await scrollTo(END);
    await wait(120);

    for (const [x, y] of looks('crew-pupil')) {
      expect(x).toBeCloseTo(-5 * unit);
      expect(y).toBeCloseTo(-4 * unit);
    }
    expect(looks('crew-white').flat().map(Math.abs)).toEqual([0, 0, 0, 0]);
  });
});

describe('The Crew on Today: lean and blink', () => {
  it('The Crew leans with the scroll and stands straight 140 ms after it', async () => {
    await show();

    await scrollTo(10);
    expect(lean()).toBe('3.5deg');
    await wait(139);
    expect(lean()).toBe('3.5deg');
    await wait(1);

    expect(lean()).toBe('0deg');
  });

  it('The Crew moves left and up while it leans, then back', async () => {
    await show();

    await scrollTo(END);
    const leaning = characterAt();
    await wait(140);
    const straight = characterAt();

    expect(Number(leaning?.[0]?.translateX)).toBeLessThan(Number(straight?.[0]?.translateX));
    expect(Number(leaning?.[1]?.translateY)).toBeLessThan(Number(straight?.[1]?.translateY));
  });

  it('The Crew blinks once scrolling has stopped, and opens its eyes again', async () => {
    await show();

    await scrollTo(100);
    await wait(100);
    await scrollTo(200);
    await wait(139);
    expect(new Set(openness())).toEqual(new Set([1]));
    await wait(121);
    for (const scale of openness()) expect(scale).toBeCloseTo(0.08);
    await wait(130);

    expect(new Set(openness())).toEqual(new Set([1]));
  });
});

const still = () => ({ lean: lean(), open: openness(), looks: looks('crew-pupil') });
const STILL = { lean: '0deg', open: [1, 1, 1, 1] };

async function expectStill() {
  for (const ms of [0, 260]) {
    await wait(ms);
    expect(still()).toMatchObject(STILL);
    expect(still().looks.flat().map(Math.abs)).toEqual([0, 0, 0, 0]);
  }
}

describe('The Crew on Today with reduced motion', () => {
  it('The Crew stays still with reduced motion', async () => {
    motion.reduced = true;
    await show();

    await scrollTo(END);

    await expectStill();
  });
});

describe('The Crew on Today when the motion setting changes', () => {
  const setReduced = async (on: boolean) => {
    await act(async () => motionListeners.forEach((listener) => listener(on)));
    await screen.rerender(<TodayScreen />);
  };

  it.each([
    ['a lean', 0],
    ['a blink', 260],
  ])('The Crew drops %s under way when the setting is turned on', async (_, ms) => {
    await show();
    await scrollTo(END);
    await wait(ms);
    const moving = still();

    await setReduced(true);

    expect(moving).not.toMatchObject(STILL);
    await expectStill();
  });

  it('The Crew moves again once the setting is turned off while the app runs', async () => {
    motion.reduced = true;
    await show();
    motion.reduced = false;
    await setReduced(false);

    await scrollTo(10);
    expect(lean()).toBe('3.5deg');
    expect(looks('crew-pupil')[0]?.[0]).toBeLessThan(0);
    await wait(260);

    expect(lean()).toBe('0deg');
    for (const scale of openness()) expect(scale).toBeCloseTo(0.08);
  });
});

describe('The Crew on Today: the pupils while the list moves', () => {
  const unit = () => Number(screenWidth()) / CREW_ART.nothing_done.width;
  const lookX = () => Number(looks('crew-pupil')[0]?.[0]);

  it.each([
    [60, 16],
    [120, 8],
  ])('The Crew pupils follow during a scroll at %s Hz', async (_, ms) => {
    await show();
    const events = 160 / ms;
    const seen: number[] = [];

    for (let i = 1; i <= events; i += 1) {
      await act(async () => {
        jest.advanceTimersByTime(ms);
      });
      await scrollTo((END * i) / events);
      seen.push(lookX());
    }

    const full = -5 * unit();
    expect(Math.abs(seen[events / 2 - 1] ?? 0)).toBeGreaterThan(0.2 * Math.abs(full));
    expect(Math.abs(seen.at(-1) ?? 0)).toBeGreaterThan(0.7 * Math.abs(full));
    await wait(120);
    expect(lookX()).toBeCloseTo(full);
  });

  it('The Crew pupils are right after a new header height without a scroll', async () => {
    await show();
    await scrollTo(END / 2);
    await wait(1000);
    expect(lookX()).toBeCloseTo(-2.5 * unit());

    await fireEvent(screen.getByTestId('header-block'), 'layout', layout(68 + END / 2));
    await wait(120);

    expect(lookX()).toBeCloseTo(-5 * unit());
  });
});

/** Each pupil's centre from its white's, after the move, and the room it has. */
function pupilsIn(state: string) {
  let white = { x: 0, y: 0, r: 0 };
  const pupils: { off: number; room: number }[] = [];
  for (const child of screen.getByTestId(`crew-${state}`).children) {
    if (typeof child === 'string' || !String(child.props.testID).match(/white|pupil/)) continue;
    const style = StyleSheet.flatten(child.props.style);
    const [x, y] = style.transform as Transform;
    const r = Number(style.width) / 2;
    const at = {
      x: Number(style.left) + r + Number(x?.translateX),
      y: Number(style.top) + r + Number(y?.translateY),
      r,
    };
    if (child.props.testID === 'crew-pupil') {
      pupils.push({ off: Math.hypot(at.x - white.x, at.y - white.y), room: white.r - r });
    } else if (r > white.r / 2) white = at;
  }
  return pupils;
}

describe('The Crew on Today: fully scrolled', () => {
  it.each(Object.keys(CREW_ART).map((state, presses) => ({ state, presses })))(
    'The Crew $state keeps every pupil inside its white',
    async ({ state, presses }) => {
      await show();
      for (let i = 0; i < presses; i += 1) {
        await fireEvent.press(screen.getByTestId('trial-character'));
      }

      await scrollTo(END);
      await wait(120);

      const pupils = pupilsIn(state);
      expect(pupils).toHaveLength(state === 'given_up' ? 0 : 2);
      for (const { off, room } of pupils) expect(off).toBeLessThanOrEqual(room + 0.001);
    },
  );
});
