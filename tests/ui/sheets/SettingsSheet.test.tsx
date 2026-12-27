import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { clockOf, type Clock24 } from '../../../src/domain/dates';
import type { Settings } from '../../../src/domain/settings';
import { saveFailedText } from '../../../src/domain/text';
import { NavContext, type Nav } from '../../../src/ui/nav/NavContext';
import { ToastContext } from '../../../src/ui/nav/ToastContext';
import { ContainerContext } from '../../../src/ui/services';
import { SettingsSheet } from '../../../src/ui/sheets/SettingsSheet';
import type { FakeServices } from '../fakes/fakeServices';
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
  it('SettingsSheet shows the reminder rows, then Character and the widget switch', async () => {
    const services = packServices();
    services.store.settings.selectedPackId = PACK.id;

    await draw(<SettingsSheet />, services);
    await wait(0);

    expect(screen.getByText('Shapes')).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
      'Close',
      'Morning summary time, 8:00 AM',
      'Evening review time, 9:00 PM',
      'Open, Reminder setup',
      'Connect Notion',
      'Change, Character',
      'Choose folder, Backup',
      'Open, Restore',
    ]);
    expect(screen.getByRole('switch', { name: 'Reminders' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Character sounds' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Hide task names on widget' })).not.toBeChecked();
    expect(screen.queryByText(/sync now|add widget/i)).toBeNull();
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

/** Saves into the fake store, as the real setters do. */
function savingServices(): FakeServices {
  const services = packServices();
  const save = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    services.store.settings[key] = value;
    services.store.change([]);
    return Promise.resolve({ task: null, message: 'Saved' });
  };
  services.reminders.setTime = jest.fn((which: 'morning' | 'evening', time: Clock24) =>
    save(which, time),
  );
  services.reminders.setRemindersOn = jest.fn((on: boolean) => save('remindersOn', on));
  services.reminders.setCharacterSoundsOn = jest.fn((on: boolean) => save('characterSoundsOn', on));
  return services;
}

async function open(services: FakeServices) {
  const drawn = await draw(<SettingsSheet />, services);
  await wait(0);
  return drawn;
}

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await wait(0);
};
const sounds = () => screen.getByRole('switch', { name: 'Character sounds' });

describe('SettingsSheet times', () => {
  it.each(['morning', 'evening'] as const)(
    'SettingsSheet saves the chosen %s time and shows it',
    async (which) => {
      const services = savingServices();
      services.dialogs.pickTime = async () => clockOf(6, 45);
      const { toast } = await open(services);

      await press(`settings-${which}`);

      expect(services.reminders.setTime).toHaveBeenCalledWith(which, clockOf(6, 45));
      expect(screen.getByText('6:45 AM')).toBeTruthy();
      expect(toast).toHaveBeenCalledWith('Saved');
    },
  );

  it('SettingsSheet saves nothing when the time chooser is closed', async () => {
    const services = savingServices();
    await open(services);

    await press('settings-morning');

    expect(services.reminders.setTime).not.toHaveBeenCalled();
  });

  it('SettingsSheet puts the time back when it cannot be saved', async () => {
    const services = savingServices();
    services.dialogs.pickTime = async () => clockOf(6, 45);
    services.reminders.setTime = async () => ({ task: null, message: saveFailedText });
    const { toast } = await open(services);

    await press('settings-morning');

    expect(screen.getByText('8:00 AM')).toBeTruthy();
    expect(screen.queryByText('6:45 AM')).toBeNull();
    expect(toast).toHaveBeenCalledWith(saveFailedText);
  });
});

describe('SettingsSheet switches', () => {
  it.each([
    ['reminders', 'Reminders', 'remindersOn'],
    ['sounds', 'Character sounds', 'characterSoundsOn'],
  ] as const)('SettingsSheet turns %s off and on again', async (id, name, key) => {
    const services = savingServices();
    await open(services);

    await press(`settings-${id}`);
    expect(services.store.settings[key]).toBe(false);
    expect(screen.getByRole('switch', { name })).not.toBeChecked();
    await wait(1000);
    await press(`settings-${id}`);

    expect(services.store.settings[key]).toBe(true);
    expect(screen.getByRole('switch', { name })).toBeChecked();
  });
});

describe('SettingsSheet switches that wait or fail', () => {
  it('SettingsSheet shows a tap at once and ignores a second one while saving', async () => {
    const services = savingServices();
    let answer: () => void = () => undefined;
    services.reminders.setCharacterSoundsOn = jest.fn(
      () =>
        new Promise<{ task: null; message: string }>((resolve) => {
          answer = () => resolve({ task: null, message: saveFailedText });
        }),
    );
    await open(services);

    await press('settings-sounds');
    await wait(1000);
    await press('settings-sounds');

    expect(sounds()).not.toBeChecked();
    expect(services.reminders.setCharacterSoundsOn).toHaveBeenCalledTimes(1);
    await act(async () => answer());
    expect(sounds()).toBeChecked();
  });

  it('SettingsSheet puts a switch back when saving throws', async () => {
    const services = savingServices();
    services.reminders.setCharacterSoundsOn = async () => {
      throw new Error('broken');
    };
    const { toast } = await open(services);

    await press('settings-sounds');

    expect(sounds()).toBeChecked();
    expect(toast).toHaveBeenCalledWith(saveFailedText);
  });
});

describe('SettingsSheet setup and unread settings', () => {
  it('SettingsSheet opens Reminder setup over itself, so that closing it comes back', async () => {
    const nav: Nav = {
      tab: 'today',
      sheets: [],
      go: jest.fn(),
      open: jest.fn(),
      replace: jest.fn(),
      close: jest.fn(),
    };
    await render(
      <ContainerContext.Provider value={packServices()}>
        <ToastContext.Provider value={jest.fn()}>
          <NavContext.Provider value={nav}>
            <SettingsSheet />
          </NavContext.Provider>
        </ToastContext.Provider>
      </ContainerContext.Provider>,
    );
    await wait(0);

    await press('settings-setup');

    expect(nav.open).toHaveBeenCalledWith({ k: 'reminderSetup' });
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it('SettingsSheet shows no control for a setting that is never read, and says so', async () => {
    const services = packServices();
    services.store.setting = () => new Promise(() => undefined);
    await open(services);
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByText('Character sounds')).toBeTruthy();

    await wait(10_000);

    expect(screen.getByText("These settings couldn't be checked. Try again.")).toBeTruthy();
  });
});
