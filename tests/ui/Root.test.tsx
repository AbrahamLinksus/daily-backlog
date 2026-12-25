import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { Root } from '../../src/ui/Root';
import { FakeServices, tap } from './fakeServices';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);

const show = async (services = new FakeServices()) => {
  await render(<Root open={async () => services} />);
  return services;
};

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));

describe('Root', () => {
  it('Root while the app starts shows its name and a spinner', async () => {
    await render(<Root open={() => new Promise(() => undefined)} />);

    expect(screen.getByText('Daily Backlog')).toBeTruthy();
    expect(screen.getByTestId('starting')).toBeTruthy();
  });

  it('Root after a failed start offers to try again', async () => {
    let fail = true;
    const open = async () => {
      if (fail) throw new Error('secret detail');
      return new FakeServices();
    };
    await render(<Root open={open} />);
    expect(screen.getByText('The app could not start.')).toBeTruthy();

    fail = false;
    await press('start-retry');

    expect(screen.getByTestId('proof-screen')).toBeTruthy();
  });
});

describe('ReminderSection', () => {
  it('ReminderSection sets a reminder at 2, 7 or 60 minutes', async () => {
    const services = await show();

    for (const minutes of [2, 7, 60]) await press(`reminder-${minutes}`);

    expect(services.calls).toEqual(['reminder 2', 'reminder 7', 'reminder 60']);
    expect(screen.getByText('Saved. The reminder is due at 2:13:00 PM.')).toBeTruthy();
    expect(screen.queryByTestId('reminder-warning')).toBeNull();
  });

  it('ReminderSection while saving disables the buttons', async () => {
    const services = new FakeServices();
    let finish: () => void = () => undefined;
    services.proof.setReminder = () =>
      new Promise((resolve) => (finish = () => resolve({ dueAt: 0 })));
    await show(services);

    await press('reminder-2');

    expect(screen.getByTestId('reminder-7')).toBeDisabled();
    await act(async () => finish());
    expect(screen.getByTestId('reminder-7')).toBeEnabled();
  });

  it('ReminderSection when saving fails says so in plain words', async () => {
    const services = new FakeServices();
    services.proof.setReminder = async () => Promise.reject(new Error('secret detail'));
    await show(services);

    await press('reminder-2');

    expect(screen.getByText("That didn't save. Try again.")).toBeTruthy();
    expect(screen.queryByText(/secret/)).toBeNull();
  });
});

describe('SoundSection', () => {
  it('SoundSection with a chosen file offers to replace it or use a Crew tone', async () => {
    await show();
    expect(screen.getByText('Choose a sound file')).toBeTruthy();

    await press('choose-sound');
    expect(screen.getByText('Replace the sound file')).toBeTruthy();

    await press('use-crew-tone');
    expect(screen.getByText('Using a Crew tone')).toBeTruthy();
  });

  it('SoundSection with a refused file shows why', async () => {
    const services = new FakeServices();
    services.proof.chooseSound = async () => 'That file is too large. Choose one under 2 MB.';
    await show(services);

    await press('choose-sound');

    expect(screen.getByText('That file is too large. Choose one under 2 MB.')).toBeTruthy();
    expect(screen.getByText('Using a Crew tone')).toBeTruthy();
  });

  it('SoundSection when the choice cannot be read offers to try again', async () => {
    const services = new FakeServices();
    const read = services.proof.sound;
    services.proof.sound = async () => Promise.reject(new Error('busy'));
    await show(services);
    expect(screen.getByTestId('sound-error')).toBeTruthy();

    services.proof.sound = read;
    await press('sound-retry');

    expect(screen.getByText('Using a Crew tone')).toBeTruthy();
  });
});

describe('PermissionSection', () => {
  it('PermissionSection shows each state with a button that opens its page', async () => {
    const services = new FakeServices();
    services.status.channelOn = false;
    await show(services);

    expect(screen.getByText("Some reminders are turned off in Android's settings")).toBeTruthy();
    expect(screen.getByLabelText('Reminder categories: Off')).toBeTruthy();
    for (const page of ['notifications', 'channel', 'exactAlarms', 'battery']) {
      await press(`permission-open-${page}`);
    }

    expect(services.calls).toEqual([
      'open notifications',
      'open channel',
      'open exactAlarms',
      'open battery',
    ]);
  });

  it('PermissionSection when a page cannot be opened says so', async () => {
    const services = new FakeServices();
    services.reminders.open = async () => Promise.reject(new Error('no activity'));
    await show(services);

    await press('permission-open-battery');

    expect(screen.getByText("Android's settings could not be opened.")).toBeTruthy();
  });

  it('PermissionSection when the states cannot be read shows an error', async () => {
    const services = new FakeServices();
    services.reminders.status = async () => Promise.reject(new Error('native'));
    await show(services);

    expect(screen.getByText('The permissions could not be read.')).toBeTruthy();
  });
});

describe('ActionSection', () => {
  it('ActionSection with no actions says so, then lists new ones newest first', async () => {
    const services = await show();
    expect(screen.getByTestId('actions-empty')).toBeTruthy();

    services.entries = [
      tap(
        'complete',
        'widget',
        new Date(2026, 11, 25, 14, 10, 5).getTime(),
        new Date(2026, 11, 25, 14, 10, 7).getTime(),
      ),
      tap(
        'snooze',
        'notification',
        new Date(2026, 11, 25, 23, 59, 0).getTime(),
        new Date(2026, 11, 26, 8, 0, 1).getTime(),
      ),
    ];
    await act(async () => services.listener());

    expect(screen.getByTestId('action-0').props.accessibilityLabel).toBe(
      'Snooze, from the notification, Tapped 25 Dec, 11:59:00 PM, Applied 26 Dec, 8:00:01 AM',
    );
    expect(screen.getByTestId('action-1').props.accessibilityLabel).toBe(
      'Done, from the widget, Tapped 25 Dec, 2:10:05 PM, Applied 2:10:07 PM',
    );
  });
});

describe('return to the app', () => {
  it('ActionSection and permissions on return to the app are read again', async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      listeners.push(listener);
      return { remove: () => undefined };
    });
    const services = await show();
    services.entries = [tap('reopen', 'widget', 1000)];
    services.status.notifications = false;

    await act(async () => listeners.forEach((listener) => listener('active')));

    expect(screen.getByTestId('action-0')).toBeTruthy();
    expect(screen.getByLabelText('Notifications: Off')).toBeTruthy();
    spy.mockRestore();
  });
});
