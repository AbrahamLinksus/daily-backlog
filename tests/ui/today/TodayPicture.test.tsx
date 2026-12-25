/** Today with a pack's own pictures, which are opaque files. */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import type { Art } from '../../../src/domain/packs';
import { LOAD_LIMIT_MS } from '../../../src/ui/today/PackPicture';
import { PLAY_MS, STOP_AFTER_MS } from '../../../src/ui/today/usePlaying';
import { motion, resetMotion } from '../reanimatedMock';
import { followMotion, styleOf, wait } from '../components/support';
import { day, show, tickId, todayServices } from './harness';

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

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
  followMotion();
});
afterEach(() => {
  jest.useRealTimers();
});

type FileArt = Extract<Art, { kind: 'file' }>;
const file = (changes: Partial<FileArt> = {}): FileArt => ({
  kind: 'file',
  uri: 'file:///packs/a/one.webp',
  stillUri: 'file:///packs/a/one.webp',
  mirror: false,
  width: 100,
  height: 200,
  animated: false,
  ...changes,
});
const moving = () =>
  file({ uri: 'file:///packs/a/two.gif', stillUri: 'file:///packs/a/two.webp', animated: true });

async function showPack(art: FileArt) {
  const services = todayServices(day(0, 2));
  services.store.settings.selectedPackId = '00000000-pack';
  services.characters.artFor = jest.fn(() => art);
  return show(services);
}

const image = () => screen.getByTestId('pack-picture');
const load = () =>
  fireEvent(image(), 'load', {
    nativeEvent: { cacheType: 'none', source: { url: '', width: 1, height: 1 } },
  });
/** expo-image hands its native view the source as a list. */
const shown = () => JSON.stringify(image().props.source);

describe('TodayScreen with a pack', () => {
  it('TodayScreen draws the chosen pack picture at its own shape, without a label', async () => {
    const services = await showPack(file());

    expect(services.characters.artFor).toHaveBeenCalledWith('00000000-pack', 'nothing_done');
    expect(shown()).toContain('one.webp');
    const { width, height } = styleOf('character');
    expect(Number(height) / Number(width)).toBeCloseTo(2);
    expect(image().props.accessible).toBe(false);
    expect(screen.queryByRole('image', { name: 'The Crew' })).toBeNull();
  });

  it('TodayScreen mirrors a picture saved as mirrored', async () => {
    await showPack(file({ mirror: true }));

    expect(styleOf('pack-picture').transform).toEqual([{ scaleX: -1 }]);
  });
});

describe('TodayScreen with a pack that does not load', () => {
  it('TodayScreen uses The Crew for a picture that fails to load', async () => {
    await showPack(file());

    await fireEvent(image(), 'error', { nativeEvent: { error: 'unreadable' } });

    expect(screen.queryByTestId('pack-picture')).toBeNull();
    expect(screen.getByTestId('crew-nothing_done')).toBeTruthy();
  });

  it('TodayScreen uses The Crew for a picture that never answers', async () => {
    await showPack(file());

    await wait(LOAD_LIMIT_MS);

    expect(screen.getByTestId('crew-nothing_done')).toBeTruthy();
  });

  it('TodayScreen does not count time in the background against a picture', async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
      listeners.push(listener);
      return { remove: () => undefined };
    });
    const go = (state: AppStateStatus) => act(async () => listeners.forEach((l) => l(state)));
    await showPack(file());

    await go('background');
    await wait(LOAD_LIMIT_MS);
    await go('active');
    await wait(LOAD_LIMIT_MS - 1);

    expect(shown()).toContain('one.webp');
    await wait(1);
    expect(screen.queryByTestId('pack-picture')).toBeNull();
  });
});

describe('TodayScreen with a picture that has loaded', () => {
  it('TodayScreen keeps a picture that has loaded', async () => {
    await showPack(file());

    await load();
    await wait(LOAD_LIMIT_MS);

    expect(shown()).toContain('one.webp');
  });

  it('TodayScreen uses The Crew for a picture without a size', async () => {
    await showPack(file({ width: 0 }));

    expect(screen.getByTestId('crew-nothing_done')).toBeTruthy();
  });
});

describe('TodayScreen with a picture that changes', () => {
  const byState = async () => {
    const services = todayServices(day(0, 2));
    services.store.settings.selectedPackId = '00000000-pack';
    services.characters.artFor = (_, state) =>
      file({ uri: `file:///packs/a/${state}.webp`, stillUri: `file:///packs/a/${state}.webp` });
    return show(services);
  };

  it('TodayScreen shows the new state picture, and blames it for no old failure', async () => {
    await byState();
    const old = image().props.onError as (event: unknown) => void;

    await fireEvent.press(screen.getByTestId(tickId(1)));
    await act(async () => old({ nativeEvent: { error: 'late' } }));

    expect(shown()).toContain('nearly_there.webp');
  });
});

describe('TodayScreen with an animated picture', () => {
  const scroll = (event: string) => fireEvent(screen.getByTestId('today-scroll'), event);

  it('TodayScreen plays it once, then shows the first frame', async () => {
    await showPack(moving());
    expect(shown()).toContain('two.gif');

    await wait(PLAY_MS);

    expect(shown()).toContain('two.webp');
  });

  it('TodayScreen plays it while scrolling and stops shortly after', async () => {
    await showPack(moving());
    await wait(PLAY_MS);

    await scroll('scrollBeginDrag');
    await scroll('scrollEndDrag');
    await scroll('momentumScrollBegin');
    await wait(1000);
    expect(shown()).toContain('two.gif');
    await scroll('momentumScrollEnd');
    await wait(STOP_AFTER_MS);

    expect(shown()).toContain('two.webp');
  });

  it('TodayScreen with reduced motion shows only the first frame', async () => {
    motion.reduced = true;
    await showPack(moving());

    await scroll('scrollBeginDrag');

    expect(shown()).toContain('two.webp');
  });
});
