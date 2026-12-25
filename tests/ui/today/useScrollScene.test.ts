import { describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import { buildScene, characterStyle } from '../../../src/ui/today/scrollEffect';
import { useScrollScene } from '../../../src/ui/today/useScrollScene';

type Mocks = typeof import('../reanimatedMock');

jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('../reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

const measures = { P: 390, V: 763, helloH: 420, safeTop: 24, windowHeight: 844, wide: false };
const scene = buildScene(measures, { nw: 200, nh: 160 });
const glow = { width: 1000, height: 1000 };

async function scrolledStyle(leans?: boolean) {
  const hook = await renderHook(() => useScrollScene(scene, glow, leans));
  const onScroll = hook.result.current.onScroll as unknown as (event: object) => void;
  await act(async () => onScroll({ nativeEvent: { contentOffset: { x: 0, y: scene.travel } } }));
  await hook.rerender(undefined);
  return hook.result.current.styles.character;
}

describe('useScrollScene', () => {
  it('useScrollScene by default does not lean the character', async () => {
    expect(await scrolledStyle()).toEqual(characterStyle(scene, scene.travel, false));
  });

  it('useScrollScene for The Crew shifts the character as it leans', async () => {
    expect(await scrolledStyle(true)).not.toEqual(characterStyle(scene, scene.travel, false));
  });
});
