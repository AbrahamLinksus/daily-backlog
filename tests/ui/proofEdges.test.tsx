import { expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { Root } from '../../src/ui/Root';
import { FakeServices, tap } from './fakeServices';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);

const show = async (services = new FakeServices()) => {
  const view = await render(<Root open={async () => services} />);
  return { services, view };
};

/**
 * Two clicks before the screen is drawn again, so only the guard in the code can stop the second.
 * `fireEvent` draws after each press, so the button's click handler is called directly.
 */
const doubleTap = async (testID: string) => {
  const { onClick } = screen.getByTestId(testID).props as { onClick: (event: object) => void };
  const event = { nativeEvent: {}, stopPropagation: () => undefined };
  await act(async () => {
    onClick(event);
    onClick(event);
  });
};

const never = () => new Promise<never>(() => undefined);

const PAGES = ['notifications', 'channel', 'exactAlarms', 'battery'];
const BUTTONS = [
  'reminder-2',
  'reminder-7',
  'reminder-60',
  'use-crew-tone',
  'choose-sound',
  ...PAGES.map((page) => `permission-open-${page}`),
];

// Double taps.
it.each(BUTTONS)('%s tapped twice at once runs its call once', async (testID) => {
  const services = new FakeServices();
  let calls = 0;
  const count = () => {
    calls += 1;
    return never();
  };
  services.proof.setReminder = count;
  services.proof.useCrewTone = count;
  services.proof.chooseSound = count;
  services.reminders.open = count;
  await show(services);

  await doubleTap(testID);
  await fireEvent.press(screen.getByTestId(testID));

  expect(calls).toBe(1);
});

it.each(['sound', 'permissions', 'actions', 'problems'])(
  '%s retry tapped twice ends on the value',
  async (name) => {
    const services = new FakeServices();
    let broken = true;
    const guard = () => {
      if (broken) throw new Error('secret detail');
    };
    services.proof.sound = async () => (guard(), 'crew');
    services.reminders.status = async () => (guard(), services.status);
    services.proof.actions = () => (guard(), []);
    services.proof.events = async () => (guard(), []);
    await show(services);
    broken = false;

    await doubleTap(`${name}-retry`);

    expect(screen.queryByTestId(`${name}-error`)).toBeNull();
  },
);

it('start retry tapped twice starts the screen once', async () => {
  let fail = true;
  const open = async () => {
    if (fail) throw new Error('secret detail');
    return new FakeServices();
  };
  await render(<Root open={open} />);
  fail = false;

  await doubleTap('start-retry');

  expect(screen.getAllByTestId('proof-screen')).toHaveLength(1);
});

// Leaving the screen.
it.each([
  ['reminder-2', 'resolves'],
  ['reminder-2', 'rejects'],
  ['choose-sound', 'resolves'],
  ['choose-sound', 'rejects'],
  ['permission-open-battery', 'rejects'],
])('leaving after %s, and the call then %s, is silent', async (testID, how) => {
  const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const services = new FakeServices();
  let finish: () => void = () => undefined;
  const held = () =>
    new Promise<never>((resolve, reject) => {
      finish = how === 'resolves' ? () => resolve(null as never) : () => reject(new Error('late'));
    });
  services.proof.setReminder = held;
  services.proof.chooseSound = held;
  services.reminders.open = held;
  let listening = 0;
  services.proof.subscribe = () => {
    listening += 1;
    return () => void (listening -= 1);
  };
  const { view } = await show(services);
  await fireEvent.press(screen.getByTestId(testID));

  await view.unmount();
  await act(async () => finish());

  expect(errors).not.toHaveBeenCalled();
  expect(listening).toBe(0);
  errors.mockRestore();
});

// Recorded actions.
it('one action is one labelled row', async () => {
  const services = new FakeServices();
  services.entries = [tap('tomorrow', 'notification', new Date(2026, 11, 31, 23, 59).getTime())];

  await show(services);

  expect(screen.getAllByTestId(/^action-\d+$/)).toHaveLength(1);
  expect(screen.getByTestId('action-0').props.accessibilityLabel).toBe(
    'Move to tomorrow, from the notification, Tapped 31 Dec, 11:59:00 PM, Applied 11:59:00 PM',
  );
  expect(screen.queryByTestId('actions-empty')).toBeNull();
});

it('a few hundred actions each get their own testID', async () => {
  const services = new FakeServices();
  services.entries = Array.from({ length: 400 }, (_, i) => tap('snooze', 'widget', i * 1000));

  await show(services);

  const ids = screen.getAllByTestId(/^action-\d+$/).map((row) => row.props.testID as string);
  expect(new Set(ids).size).toBe(400);
});

it('an entry with an unknown kind and no tap time still reads as a row', async () => {
  const services = new FakeServices();
  const logged = new Date(2026, 11, 24, 0, 0).getTime();
  services.entries = [{ at: logged, event: 'action', data: {} }];

  await show(services);

  expect(screen.getByTestId('action-0').props.accessibilityLabel).toBe(
    'Other action, from the notification, Tap time unknown, Applied 24 Dec, 12:00:00 AM',
  );
});

// Testids and labels.
it('every button and row has a testID of its own and a spoken name', async () => {
  const services = new FakeServices();
  services.entries = [tap('complete', 'widget', 1000), tap('reopen', 'widget', 2000)];
  services.problems = [{ at: 1000, code: 'publish.failed' }];
  await show(services);

  const buttons = screen.getAllByRole('button');
  const ids = buttons.map((b) => b.props.testID as string);
  const names = buttons.map((b) => b.props.accessibilityLabel as string);
  const rows = [...PAGES.map((page) => `permission-${page}`), 'action-0', 'action-1', 'problem-0'];

  expect(ids.sort()).toEqual([...BUTTONS].sort());
  expect(new Set(names).size).toBe(names.length);
  expect(names.every(Boolean)).toBe(true);
  for (const id of rows) {
    expect(screen.getAllByTestId(id)).toHaveLength(1);
    expect(screen.getByTestId(id).props.accessibilityLabel).toBeTruthy();
  }
});
