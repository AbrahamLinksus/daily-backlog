/** Notices, a missing file, problems, permissions and a failed save, with the real adapters. */
import { beforeAll, beforeEach, expect, it, jest } from '@jest/globals';
import { act, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { SqliteTaskStore } from '../../src/adapters/sqlite/sqliteTaskStore';
import { notAcceptedText, soundProblemText } from '../../src/domain/text';
import { getContainer } from '../../src/app/container';
import { startDrainTriggers } from '../../src/app/triggers';
import {
  setUpApp,
  FAILED,
  PACK,
  listeners,
  settle,
  press,
  open,
  comeBack,
  at,
  hashes,
  sent,
  soundFiles,
} from './appHarness';
import { device, files } from './fakeDevice';

const fake = () => jest.requireActual<typeof import('./fakeDevice')>('./fakeDevice');
jest.mock('expo', () => fake().expoModule);
jest.mock('expo-file-system', () => fake().fileSystemModule);
jest.mock('expo-sqlite', () => fake().sqliteModule);
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);

const MISSING = "Your sound file is missing. The phone's default plays.";
const SAVED = 'Saved. The reminder is due at 2:12:00 PM.';
const file = (digit: string) => `doc/packs/${PACK}/sounds/${digit.repeat(64)}.wav`;

setUpApp();
// As `index.ts` does, after the AppState spy is in place.
beforeAll(() => startDrainTriggers(getContainer, AppState));
beforeEach(() => {
  files.clear();
  device.status = {
    notifications: true,
    channelOn: true,
    exactAlarms: true,
    batteryUnrestricted: true,
  };
});

const leave = async () => {
  await act(async () => listeners.forEach((listener) => listener('background')));
  await settle();
};
const chooseFile = async (digit: string) => {
  device.picked = 'content://picked';
  device.sound = { digit };
  await press('choose-sound');
};
const failNextWrite = () =>
  jest.spyOn(SqliteTaskStore.prototype, 'mutate').mockRejectedValueOnce(new Error('secret detail'));

it('a not accepted notice stays while away and goes once the return has retried', async () => {
  await open();
  device.broken.set('publish', 'throws');
  await press('reminder-2');
  await press('use-crew-tone');
  await leave();
  expect(screen.getByTestId('reminder-notice')).toHaveTextContent(notAcceptedText.reminder);
  expect(screen.getByTestId('sound-notice')).toHaveTextContent(notAcceptedText.sound);
  const before = device.published.length;

  device.broken.clear();
  await comeBack();

  expect(device.published.length).toBeGreaterThan(before);
  expect(screen.queryByTestId('reminder-notice')).toBeNull();
  expect(screen.queryByTestId('sound-notice')).toBeNull();
});

it('a failed save and a refused file are still said after a return', async () => {
  await open();
  failNextWrite();
  await press('reminder-2');
  device.picked = 'content://picked';
  device.sound = { problem: 'too_large' };
  await press('choose-sound');

  await leave();
  await comeBack();

  expect(screen.getByTestId('reminder-notice')).toHaveTextContent(FAILED);
  expect(screen.getByTestId('sound-notice')).toHaveTextContent(soundProblemText.too_large);
});

it('a chosen file that disappears is said to be missing until another is chosen', async () => {
  await open();
  await chooseFile('a');
  files.delete(file('a'));

  await comeBack();
  expect(screen.getByTestId('sound-current')).toHaveTextContent(MISSING);
  expect(screen.getByText('Replace the sound file')).toBeTruthy();
  expect(sent().sounds.byState).toEqual({});

  await chooseFile('b');
  expect(screen.getByTestId('sound-current')).toHaveTextContent('Using your sound file');
  expect(new Set(hashes())).toEqual(new Set(['b'.repeat(64)]));
});

it.each([
  ['the chosen file stays', 'choose-sound'],
  ['a file kept beside a Crew tone stays', 'use-crew-tone'],
])('after a failed store write the new file goes and %s', async (_, then) => {
  await open();
  await chooseFile('a');
  if (then === 'use-crew-tone') await press(then);
  failNextWrite();

  await chooseFile('b');
  await press('reminder-2');

  expect(screen.getByTestId('sound-notice')).toHaveTextContent(FAILED);
  expect(soundFiles()).toEqual([file('a')]);
  expect(hashes()).not.toContain('b'.repeat(64));
  expect(screen.queryByText(/secret/)).toBeNull();
});

it('after a failed store write with no file before, no file is left', async () => {
  await open();
  await press('use-crew-tone');
  failNextWrite();

  await chooseFile('b');

  expect(soundFiles()).toEqual([]);
  expect(screen.getByTestId('sound-current')).toHaveTextContent('Using a Crew tone');
});

it('after a failed store write the same file chosen again stays', async () => {
  await open();
  await chooseFile('a');
  failNextWrite();

  await chooseFile('a');

  expect(soundFiles()).toEqual([file('a')]);
  expect(screen.getByTestId('sound-current')).toHaveTextContent('Using your sound file');
});

const ROW = /^[a-z_.]+( [A-Za-z_]+)?, \d{1,2} [A-Z][a-z]{2}, \d{1,2}:\d\d:\d\d [AP]M$/;
const problems = () =>
  screen.getAllByTestId(/^problem-\d+$/).map((row) => row.props.accessibilityLabel as string);

it('recent problems show the event, the code and the time of a failure, never its text', async () => {
  device.broken.set('publish', 'throws');
  await open();
  await press('reminder-2');

  expect(problems()).toContain('publish.failed ERR_FAKE, 24 Dec, 2:10:00 PM');
  for (const row of problems()) expect(row).toMatch(ROW);
  expect(screen.queryByText(/secret/)).toBeNull();
});

it('recent problems pass on nothing else that a log line holds', async () => {
  const data = { code: 'EBUSY', path: 'private-path', title: 'private-title', message: 'secret' };
  const line = { at: new Date(2026, 11, 24, 9, 5, 3).getTime(), event: 'sound.unreadable', data };
  files.set('doc/log.jsonl', { text: JSON.stringify(line), modified: 1 });
  await open();

  expect(problems()).toContain('sound.unreadable EBUSY, 24 Dec, 9:05:03 AM');
  expect(screen.queryByText(/private|secret/)).toBeNull();
});

it.each([
  ['notifications', 'notifications'],
  ['channelOn', 'channel'],
  ['exactAlarms', 'exactAlarms'],
] as const)(
  'with %s off the reminder is sent, with a warning and a way on',
  async (field, page) => {
    device.status[field] = false;
    await open();
    const before = device.published.length;

    at(24, 14, 10);

    await press('reminder-2');
    await press(`permission-open-${page}`);

    expect(device.published.length).toBeGreaterThan(before);
    expect(screen.getByTestId('reminder-warning')).toHaveTextContent(/may not appear/);
    expect(device.opened.at(-1)).toBe(page);
    device.status[field] = true;
    await comeBack();
    expect(screen.queryByTestId('reminder-warning')).toBeNull();
    expect(screen.getByTestId('reminder-notice')).toHaveTextContent(SAVED);
  },
);
