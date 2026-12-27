import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { saveFailedText } from '../../../src/domain/text';
import { SettingsSheet } from '../../../src/ui/sheets/SettingsSheet';
import type { FakeServices } from '../fakes/fakeServices';
import { wait } from '../components/support';
import { fakePhone } from '../fakes/phone';
import { draw, packServices } from './charactersSetup';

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

const BY_HAND = 'Long-press the home screen, then choose Widgets.';

async function open(services: FakeServices) {
  const drawn = await draw(<SettingsSheet />, services);
  await wait(0);
  return drawn;
}

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await wait(0);
};

function pinning(requestPin: () => Promise<boolean>): FakeServices {
  const services = packServices();
  services.widget = { canPin: async () => true, requestPin: jest.fn(requestPin) };
  return services;
}

const addButton = () => screen.queryByRole('button', { name: 'Add widget' });

describe('SettingsSheet Add widget', () => {
  it.each([
    ['says no', async () => false],
    ['fails', async () => Promise.reject(new Error('broken'))],
    ['never answers', () => new Promise<boolean>(() => undefined)],
  ])('SettingsSheet shows no Add widget row when the launcher %s', async (_, canPin) => {
    const services = packServices();
    services.widget.canPin = canPin;

    await open(services);

    expect(addButton()).toBeNull();
  });

  it('SettingsSheet shows Add widget only once the launcher has said yes', async () => {
    const services = packServices();
    let answer: (can: boolean) => void = () => undefined;
    services.widget.canPin = () => new Promise((resolve) => (answer = resolve));
    await open(services);
    expect(addButton()).toBeNull();

    await act(async () => answer(true));

    expect(addButton()).toBeTruthy();
  });
});

describe('SettingsSheet Add widget pressed', () => {
  it('SettingsSheet asks the launcher once for a double tap', async () => {
    const services = pinning(() => new Promise(() => undefined));
    await open(services);

    await press('settings-add-widget');
    await wait(1000);
    await press('settings-add-widget');

    expect(services.widget.requestPin).toHaveBeenCalledTimes(1);
  });

  it('SettingsSheet says nothing more when the launcher takes the request', async () => {
    await open(pinning(async () => true));

    await press('settings-add-widget');

    expect(screen.queryByText(BY_HAND)).toBeNull();
  });

  it.each([
    ['is refused', async () => false],
    ['fails', async () => Promise.reject(new Error('broken'))],
  ])('SettingsSheet says how to add it by hand when the request %s', async (_, requestPin) => {
    await open(pinning(requestPin));

    await press('settings-add-widget');

    expect(screen.getByText(BY_HAND)).toBeTruthy();
  });
});

const hideNames = () => screen.getByRole('switch', { name: 'Hide task names on widget' });

describe('SettingsSheet Hide task names on widget', () => {
  it('SettingsSheet saves the switch and shows it', async () => {
    const services = packServices();
    services.reminders.setHideNamesOnWidget = jest.fn(async (on: boolean) => {
      services.store.settings.hideNamesOnWidget = on;
      services.store.change([]);
      return { task: null, message: 'Saved' };
    });
    const { toast } = await open(services);

    await press('settings-hide-names');

    expect(services.reminders.setHideNamesOnWidget).toHaveBeenCalledWith(true);
    expect(hideNames()).toBeChecked();
    expect(toast).toHaveBeenCalledWith('Saved');
  });

  it('SettingsSheet puts the switch back when it cannot be saved', async () => {
    const services = packServices();
    services.reminders.setHideNamesOnWidget = async () => ({
      task: null,
      message: saveFailedText,
    });
    const { toast } = await open(services);

    await press('settings-hide-names');

    expect(hideNames()).not.toBeChecked();
    expect(toast).toHaveBeenCalledWith(saveFailedText);
  });
});

describe('SettingsSheet Add widget after a return', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ['shows the row once the launcher can', false, true],
    ['takes the row away once the launcher cannot', true, false],
  ])('SettingsSheet %s on the return to the app', async (_, before, after) => {
    const phone = fakePhone();
    let can = before;
    const services = packServices();
    services.widget.canPin = async () => can;
    await open(services);

    can = after;
    await phone.appState('active');

    expect(addButton() !== null).toBe(after);
  });

  it('SettingsSheet does not ask the launcher while the app leaves the front', async () => {
    const phone = fakePhone();
    const services = packServices();
    const canPin = jest.fn(async () => true);
    services.widget.canPin = canPin;
    await open(services);

    await phone.appState('background');

    expect(canPin).toHaveBeenCalledTimes(1);
  });
});
