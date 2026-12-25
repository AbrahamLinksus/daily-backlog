import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { SettingsSheet } from '../../../src/ui/sheets/SettingsSheet';
import { styleOf, wait } from '../components/support';
import { draw, PACK, packServices } from './charactersSetup';

let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

beforeEach(() => {
  mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('SettingsSheet', () => {
  it('SettingsSheet shows the Character row with the chosen pack, and no other row', async () => {
    const services = packServices();
    services.store.settings.selectedPackId = PACK.id;

    await draw(<SettingsSheet />, services);
    await wait(0);

    expect(screen.getByText('Shapes')).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
      'Close',
      'Change, Character',
    ]);
    expect(screen.queryByText(/reminder|notion|backup|widget|morning|evening/i)).toBeNull();
  });

  it('SettingsSheet names The Crew when the chosen pack is gone', async () => {
    const services = packServices();
    services.store.settings.selectedPackId = 'gone';

    await draw(<SettingsSheet />, services);
    await wait(0);

    expect(screen.getByText('The Crew')).toBeTruthy();
  });
});

describe('SettingsSheet opening and waiting', () => {
  it('SettingsSheet opens Character in its place', async () => {
    const { replace } = await draw(<SettingsSheet />, packServices());

    await fireEvent.press(screen.getByTestId('settings-character'));

    expect(replace).toHaveBeenCalledWith({ k: 'characters' });
  });

  it('SettingsSheet says so when the packs never answer', async () => {
    const services = packServices();
    services.characters.list = () => new Promise(() => undefined);
    await draw(<SettingsSheet />, services);
    expect(screen.getByText('Loading characters')).toBeTruthy();

    await wait(10_000);

    expect(screen.getByText("The characters couldn't be loaded.")).toBeTruthy();
  });
});

describe('SettingsSheet with large text or an unread choice', () => {
  it.each([
    [1, 'row'],
    [2, 'column'],
  ])('SettingsSheet at text scale %s lays the row out as a %s', async (fontScale, direction) => {
    mockWindow = { width: 320, height: 640, scale: 2, fontScale };

    await draw(<SettingsSheet />, packServices());

    expect(styleOf('settings-row').flexDirection).toBe(direction);
  });

  it('SettingsSheet says so when the choice is never read', async () => {
    const services = packServices();
    services.store.setting = () => new Promise(() => undefined);
    await draw(<SettingsSheet />, services);

    await wait(10_000);

    expect(screen.getByText("The characters couldn't be loaded.")).toBeTruthy();
  });
});
