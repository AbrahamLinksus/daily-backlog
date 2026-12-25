/** The times on the screen against what the native side is handed and what was really tapped. */
import { beforeAll, beforeEach, expect, it, jest } from '@jest/globals';
import { screen, within } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { getContainer } from '../../src/app/container';
import { startDrainTriggers } from '../../src/app/triggers';
import { setUpApp, press, open, comeBack, sent, at } from './appHarness';
import { device, files } from './fakeDevice';

const fake = () => jest.requireActual<typeof import('./fakeDevice')>('./fakeDevice');
jest.mock('expo', () => fake().expoModule);
jest.mock('expo-file-system', () => fake().fileSystemModule);
jest.mock('expo-sqlite', () => fake().sqliteModule);
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);

setUpApp();
// As `index.ts` does, after the AppState spy is in place.
beforeAll(() => startDrainTriggers(getContainer, AppState));
beforeEach(() => {
  files.delete('doc/log.jsonl');
  device.actions = [];
});

const taskAlarms = () => sent().alarms.filter((a) => a.kind === 'task');

/**
 * Presses a reminder button with the clock at `set`, and gives the alarms that this press added.
 * Each press moves the fake clock on, so it is set just before.
 */
async function added(minutes: number, set: Date) {
  await press('use-crew-tone');
  const before = new Set(taskAlarms().map((a) => a.taskId));
  jest.setSystemTime(set);
  await press(`reminder-${minutes}`);
  return taskAlarms().filter((a) => !before.has(a.taskId));
}

it('the tests run in the fixed zone, not in that of the PC', () => {
  expect(new Date(2026, 11, 24, 12).getTimezoneOffset()).toBe(-60);
  expect(new Date(2027, 5, 24, 12).getTimezoneOffset()).toBe(-120);
});

it.each([
  [2, [24, 14, 10, 5], '2026-12-24T14:13', 'at 2:13:00 PM'],
  [7, [24, 14, 10, 59], '2026-12-24T14:18', 'at 2:18:00 PM'],
  [60, [24, 14, 10, 0], '2026-12-24T15:10', 'at 3:10:00 PM'],
  [2, [24, 23, 58, 30], '2026-12-25T00:01', 'tomorrow at 12:01:00 AM'],
  [2, [24, 23, 59, 59], '2026-12-25T00:02', 'tomorrow at 12:02:00 AM'],
  [7, [24, 23, 55, 0], '2026-12-25T00:02', 'tomorrow at 12:02:00 AM'],
  [60, [24, 23, 0, 0], '2026-12-25T00:00', 'tomorrow at 12:00:00 AM'],
  [60, [24, 23, 59, 59], '2026-12-25T01:00', 'tomorrow at 1:00:00 AM'],
  [60, [24, 22, 59, 0], '2026-12-24T23:59', 'at 11:59:00 PM'],
  [2, [24, 0, 0, 1], '2026-12-24T00:03', 'at 12:03:00 AM'],
] as const)(
  'a %i minute reminder set at %j shows the time of the alarm it sends',
  async (minutes, [day, hours, mins, seconds], wall, words) => {
    await open();
    const alarms = await added(minutes, new Date(2026, 11, day, hours, mins, seconds));

    expect(alarms.map((a) => a.when.wall)).toEqual([wall]);
    expect(screen.getByTestId('reminder-notice')).toHaveTextContent(
      `Saved. The reminder is due ${words}.`,
    );
  },
);

it('a reminder into the skipped spring hour shows when the alarm will really ring', async () => {
  await open();

  const alarms = await added(60, new Date(2027, 2, 28, 1, 30));

  // Kotlin moves the wall time that does not exist forward by the hour.
  expect(alarms.map((a) => a.when.wall)).toEqual(['2027-03-28T02:30']);
  expect(screen.getByText('Saved. The reminder is due at 3:30:00 AM.')).toBeTruthy();
});

const tapAt = (n: number, time: Date) => ({
  id: `00000000-0000-4000-8000-b${String(n).padStart(11, '0')}`,
  seq: n,
  kind: 'snooze',
  taskId: '00000000-0000-4000-8000-000000000001',
  at: time.getTime(),
  tapDay: '2026-12-24',
  from: 'notification',
});

/** The newest row: its spoken label, and that the two lines on it say the same. */
function expectRow(tapped: string, applied: string) {
  const row = screen.getByTestId('action-0');
  expect(row.props.accessibilityLabel).toBe(
    `Snooze, from the notification, Tapped ${tapped}, Applied ${applied}`,
  );
  expect(within(row).getByText(`Tapped ${tapped}`)).toBeTruthy();
  expect(within(row).getByText(`Applied ${applied}`)).toBeTruthy();
}

it.each([
  [
    'two seconds later',
    new Date(2026, 11, 24, 14, 0, 5),
    [24, 14, 0, 7],
    '24 Dec, 2:00:05 PM',
    '2:00:07 PM',
  ],
  [
    'on opening, hours later',
    new Date(2026, 11, 24, 9, 15, 30),
    [24, 14, 10, 0],
    '24 Dec, 9:15:30 AM',
    '2:10:00 PM',
  ],
  [
    'just after midnight',
    new Date(2026, 11, 24, 23, 59, 59),
    [25, 0, 0, 1],
    '24 Dec, 11:59:59 PM',
    '25 Dec, 12:00:01 AM',
  ],
] as const)(
  'a tap applied %s shows the tapped and the applied time',
  async (_, tappedAt, [day, hours, mins, seconds], tapped, applied) => {
    await open();
    device.actions = [tapAt(day * 100_000 + hours * 3600 + mins * 60 + seconds, tappedAt)];
    at(day, hours, mins, seconds);

    await comeBack();

    expectRow(tapped, applied);
  },
);

it('the applied time of a tap does not move when the app is opened again', async () => {
  await open();
  device.actions = [tapAt(9_000_001, new Date(2026, 11, 24, 14, 0, 5))];
  at(24, 14, 0, 7);
  await comeBack();

  at(24, 18, 30);
  await comeBack();

  expectRow('24 Dec, 2:00:05 PM', '2:00:07 PM');
  expect(screen.getAllByTestId(/^action-\d+$/)).toHaveLength(1);
});
