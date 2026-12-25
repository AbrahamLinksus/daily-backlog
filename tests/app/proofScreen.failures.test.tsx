/** The app as shipped when the native side fails, stays silent or changes behind its back. */
import { expect, it, jest } from '@jest/globals';
import { act, screen } from '@testing-library/react-native';

import { notAcceptedText } from '../../src/domain/text';
import { setUpApp, FAILED, listeners, settle, press, open, comeBack, sent, at } from './appHarness';
import { device } from './fakeDevice';

const fake = () => jest.requireActual<typeof import('./fakeDevice')>('./fakeDevice');
jest.mock('expo', () => fake().expoModule);
jest.mock('expo-file-system', () => fake().fileSystemModule);
jest.mock('expo-sqlite', () => fake().sqliteModule);
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);

setUpApp();

it.each(['pick', 'saveSound'] as const)(
  'a failing %s says so and keeps the old sound',
  async (name) => {
    await open();
    await press('use-crew-tone');
    device.picked = 'content://picked';
    device.broken.set(name, 'throws');

    await press('choose-sound');

    expect(screen.getByTestId('sound-notice')).toHaveTextContent(FAILED);
    expect(screen.getByText('Using a Crew tone')).toBeTruthy();
    expect(screen.queryByText(/secret/)).toBeNull();
    expect(screen.getByTestId('choose-sound')).toBeEnabled();
  },
);

it.each(['publish', 'readActions'] as const)(
  'a failing %s is told for a reminder and for a sound',
  async (name) => {
    await open();
    device.broken.set(name, 'throws');

    await press('reminder-2');
    await press('use-crew-tone');

    expect(screen.getByTestId('reminder-notice')).toHaveTextContent(notAcceptedText.reminder);
    expect(screen.getByTestId('sound-notice')).toHaveTextContent(notAcceptedText.sound);
  },
);

it('failing permission calls show words and the screen recovers', async () => {
  device.broken.set('status', 'throws');
  await open();
  expect(screen.getByTestId('permissions-error')).toBeTruthy();

  device.broken.clear();
  await press('permissions-retry');
  device.broken.set('openSettings', 'throws');
  await press('permission-open-battery');

  expect(screen.getByTestId('permissions-notice')).toHaveTextContent(
    "Android's settings could not be opened.",
  );
});

it.each([
  ['publish', 'reminder-2', 'reminder-60'],
  ['saveSound', 'choose-sound', 'use-crew-tone'],
  ['pick', 'choose-sound', 'use-crew-tone'],
  ['openSettings', 'permission-open-battery', 'permission-open-channel'],
] as const)(
  'a %s that never answers keeps only its own section busy',
  async (name, tapped, neighbour) => {
    await open();
    device.picked = 'content://picked';
    device.broken.set(name, 'hangs');

    await press(tapped);
    await act(() => jest.advanceTimersByTimeAsync(60_000));

    expect(screen.getByTestId(neighbour)).toBeDisabled();
    const other = name === 'openSettings' ? 'reminder-2' : 'permission-open-battery';
    expect(screen.getByTestId(other)).toBeEnabled();

    device.broken.clear();
    await act(async () => device.held.forEach((finish) => finish()));
    await settle();
    expect(screen.getByTestId(neighbour)).toBeEnabled();
  },
);

it('leaving the screen while a publish runs still arms the reminder', async () => {
  const view = await open();
  device.broken.set('publish', 'hangs');
  at(24, 14, 10);
  await press('reminder-7');
  const before = device.published.length;

  await view.unmount();
  device.broken.clear();
  await act(async () => device.held.forEach((finish) => finish()));
  await settle();

  expect(device.published).toHaveLength(before + 1);
  expect(sent().alarms.map((a) => a.when.wall)).toContain('2026-12-24T14:17');
  expect(listeners.size).toBe(0);
});

it('a permission granted while the app was away shows on return', async () => {
  device.status.exactAlarms = false;
  await open();
  expect(screen.getByLabelText('Exact alarms: Off')).toBeTruthy();

  device.status.exactAlarms = true;
  await comeBack();

  expect(screen.getByLabelText('Exact alarms: On')).toBeTruthy();
});

it('a status that never answered is read again on return', async () => {
  device.broken.set('status', 'hangs');
  await open();
  expect(screen.getByTestId('permissions-loading')).toBeTruthy();

  device.broken.clear();
  await comeBack();

  expect(screen.getByLabelText('Notifications: On')).toBeTruthy();
});
