/** The picture question: in view, read aloud, and where the focus goes (T-93). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import {
  AccessibilityInfo,
  ScrollView,
  View,
  type MeasureLayoutOnSuccessCallback,
  type ScrollViewInstance,
} from 'react-native';

import { CharacterSheet } from '../../../src/ui/sheets/CharacterSheet';
import { SheetCard } from '../../../src/ui/sheets/SheetCard';
import { followMotion, wait } from '../components/support';
import { motion, resetMotion } from '../reanimatedMock';
import type { FakeServices } from '../fakes/fakeServices';
import { draw } from './charactersSetup';
import { editorServices, open, tap } from './editorSetup';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);
/** The height of the system's buttons under the sheet. */
let mockBottom = 0;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: mockBottom, left: 0, right: 0 }),
}));

const NO_BACKGROUND = 'This picture has no see-through background, so it shows as a rectangle.';
const poor = async () => ({ cutOff: false, seeThrough: false, animated: false });
const good = async () => ({ cutOff: false, seeThrough: true, animated: false });

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
  mockBottom = 0;
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

/** A call that waits until the test ends it. */
function held() {
  let done: () => void = () => undefined;
  let fail: () => void = () => undefined;
  const promise = new Promise<void>((resolve, reject) => {
    done = () => resolve();
    fail = () => reject(new Error('made up'));
  });
  return { promise, done: () => done(), fail: () => fail() };
}

/** What the screen reader was put on, by its words or its test ID, in order. */
function watchFocus() {
  const spy = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
  spy.mockClear();
  return () =>
    spy.mock.calls.map(([on]) => {
      const { props } = on as unknown as { props: Record<string, unknown> };
      return props['testID'] ?? props['children'];
    });
}

async function asked(services: FakeServices = editorServices(['started'])) {
  services.characters.checkPicture = poor;
  await open(services);
  await tap('picture-started');
  return services;
}

describe('CharacterSheet a second picture question', () => {
  it('CharacterSheet reads it aloud and goes to it though the words are the same', async () => {
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const focused = watchFocus();
    await asked();

    await tap('another-started');
    await wait(1000);

    expect(said.mock.calls.filter(([words]) => words === NO_BACKGROUND)).toHaveLength(2);
    expect(focused().filter((on) => on === 'picture-problems')).toHaveLength(2);
    expect(focused().at(-1)).toBe('picture-problems');
  });
});

describe('CharacterSheet focus after the answer to a picture question', () => {
  it('CharacterSheet goes to the state at Keep it and not again after a slow save', async () => {
    const save = held();
    const services = editorServices(['started']);
    services.characters.setPicture = () => save.promise;
    await asked(services);
    const focused = watchFocus();

    await tap('keep-started');
    expect(focused()).toEqual(['Started']);
    await wait(3000);
    save.done();
    await wait(1000);

    expect(screen.queryByTestId('keep-started')).toBeNull();
    expect(focused()).toEqual(['Started']);
  });

  it('CharacterSheet goes to the state when another is picked, before a slow save', async () => {
    const save = held();
    const services = editorServices(['started']);
    services.characters.setPicture = () => save.promise;
    await asked(services);
    services.characters.checkPicture = good;
    const focused = watchFocus();

    await tap('another-started');
    expect(focused()).toEqual(['Started']);
    save.done();
    await wait(1000);

    expect(focused()).toEqual(['Started']);
  });
});

describe('CharacterSheet focus when the question goes without a save', () => {
  it('CharacterSheet goes to the state when the second picker is closed', async () => {
    const services = await asked();
    services.pickers.pickPicture = async () => null;
    const focused = watchFocus();

    await tap('another-started');

    expect(screen.queryByTestId('another-started')).toBeNull();
    expect(focused()).toEqual(['Started']);
  });

  it('CharacterSheet goes to the state when Change takes the question away', async () => {
    const services = await asked();
    services.characters.checkPicture = good;
    const focused = watchFocus();

    await tap('picture-started');

    expect(screen.queryByTestId('another-started')).toBeNull();
    expect(focused()).toEqual(['Started']);
  });

  it('CharacterSheet moves nothing once the sheet has gone', async () => {
    await asked();
    const focused = watchFocus();

    await fireEvent.press(screen.getByTestId('keep-started'));
    await screen.unmount();
    await wait(1000);

    expect(focused()).toEqual([]);
  });
});

/** What the sheet's content is measured against. */
const CONTENT = {} as ReturnType<ScrollViewInstance['getInnerViewRef']>;

/** The sheet in its card, scrolled to 100 of a 600 high view, with a question asked. */
async function inCard(question: { top: number; height: number }) {
  jest.spyOn(ScrollView.prototype, 'getInnerViewRef').mockReturnValue(CONTENT);
  const measured = jest
    .spyOn(View.prototype, 'measureLayout')
    .mockImplementation((_, found) =>
      (found as MeasureLayoutOnSuccessCallback)(0, question.top, 300, question.height),
    );
  const scrolled = jest.spyOn(ScrollView.prototype, 'scrollTo');
  measured.mockClear();
  scrolled.mockClear();
  const services = editorServices(['given_up']);
  services.characters.checkPicture = poor;
  await draw(
    <SheetCard hidden={false}>
      <CharacterSheet />
    </SheetCard>,
    services,
  );
  await wait(500);
  const card = screen.getByTestId('sheet-scroll');
  await fireEvent(card, 'layout', { nativeEvent: { layout: { height: 600 } } });
  await scrollTo(100);
  await tap('picture-given_up');
  return { scrolled, measured };
}

const scrollTo = (y: number) =>
  fireEvent.scroll(screen.getByTestId('sheet-scroll'), {
    nativeEvent: { contentOffset: { y } },
  });

describe('CharacterSheet where the picture question opens', () => {
  it('CharacterSheet scrolls a question below the view up to its last line', async () => {
    const { scrolled } = await inCard({ top: 900, height: 260 });

    expect(scrolled).toHaveBeenLastCalledWith({ y: 568, animated: true });
  });

  it('CharacterSheet shows the top of a question taller than the view', async () => {
    const { scrolled } = await inCard({ top: 900, height: 700 });

    expect(scrolled).toHaveBeenLastCalledWith({ y: 892, animated: true });
  });

  it('CharacterSheet scrolls back up to a question above the view', async () => {
    const { scrolled } = await inCard({ top: 40, height: 260 });

    expect(scrolled).toHaveBeenLastCalledWith({ y: 32, animated: true });
  });

  it('CharacterSheet leaves a question that is wholly in view', async () => {
    const { scrolled } = await inCard({ top: 200, height: 260 });

    expect(scrolled).not.toHaveBeenCalled();
  });
});

describe('CharacterSheet the picture question above the system buttons', () => {
  it.each([
    [48, 616],
    [0, 568],
  ])('CharacterSheet with %i under it scrolls to %i', async (bottom, y) => {
    mockBottom = bottom;

    const { scrolled } = await inCard({ top: 900, height: 260 });

    expect(scrolled).toHaveBeenLastCalledWith({ y, animated: true });
  });

  it('CharacterSheet shows the start of a question taller than what the buttons leave', async () => {
    mockBottom = 48;

    const { scrolled } = await inCard({ top: 900, height: 570 });

    expect(scrolled).toHaveBeenLastCalledWith({ y: 892, animated: true });
  });
});

describe('CharacterSheet how it scrolls to the question', () => {
  it('CharacterSheet measures the question against what is scrolled', async () => {
    const { measured } = await inCard({ top: 900, height: 260 });

    // Compared here: a failed `toBe` would print the whole rendered tree.
    expect(measured.mock.calls[0]?.[0] === CONTENT).toBe(true);
  });

  it('CharacterSheet jumps to the question with reduced motion', async () => {
    followMotion();
    motion.reduced = true;

    const { scrolled } = await inCard({ top: 900, height: 260 });

    expect(scrolled).toHaveBeenLastCalledWith({ y: 568, animated: false });
  });
});

describe('CharacterSheet the picture question once it is in view', () => {
  it('CharacterSheet leaves the owner where they scrolled to, whatever is laid out', async () => {
    const { scrolled } = await inCard({ top: 900, height: 260 });
    await scrollTo(0);
    scrolled.mockClear();

    await fireEvent(screen.getByTestId('picture-question'), 'layout', {
      nativeEvent: { layout: { height: 600 } },
    });
    await tap('mirror-given_up');

    expect(scrolled).not.toHaveBeenCalled();
  });

  it('CharacterSheet scrolls to a second question in the same place', async () => {
    const { scrolled } = await inCard({ top: 900, height: 260 });
    await scrollTo(0);
    scrolled.mockClear();

    await tap('another-given_up');

    expect(scrolled.mock.calls).toEqual([[{ y: 568, animated: true }]]);
  });
});
