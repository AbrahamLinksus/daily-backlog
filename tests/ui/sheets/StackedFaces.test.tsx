/** A button in a column keeps its own height: Jest lays nothing out, so the style is checked. */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { CharacterSheet } from '../../../src/ui/sheets/CharacterSheet';
import { SettingsSheet } from '../../../src/ui/sheets/SettingsSheet';
import { styleOf, wait } from '../components/support';
import { draw, PACK, packServices } from './charactersSetup';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 320, height: 640, scale: 2, fontScale: 2 }),
}));

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('Sheet buttons stacked in a column with large text', () => {
  it('SettingsSheet Change does not stretch', async () => {
    await draw(<SettingsSheet />, packServices());
    await wait(0);

    expect(styleOf('settings-character-face').flexGrow).toBe(0);
  });

  it('CharacterSheet pack rows do not stretch', async () => {
    await draw(<CharacterSheet />, packServices());
    await wait(0);

    expect(styleOf('pack-crew-face').flexGrow).toBe(0);
    expect(styleOf(`pack-${PACK.id}-face`).flexGrow).toBe(0);
  });

  it('CharacterSheet Try again does not stretch', async () => {
    const services = packServices();
    services.characters.list = async () => {
      throw new Error('no list');
    };
    await draw(<CharacterSheet />, services);
    await wait(0);

    expect(styleOf('packs-retry-face').flexGrow).toBe(0);
  });
});
