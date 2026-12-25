/** The app as shipped, from a tap to the text handed to the native side. One container per file. */
import { expect, it, jest } from '@jest/globals';
import { screen } from '@testing-library/react-native';

import { soundProblemText } from '../../src/domain/text';
import { setUpApp, PACK, STATES, press, open, sent, soundFiles, hashes, at } from './appHarness';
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

it('App when the database cannot be opened says so and starts on the next try', async () => {
  device.broken.set('openDatabase', 'throws');
  await open();
  expect(screen.getByText('The app could not start.')).toBeTruthy();
  expect(screen.queryByText(/secret/)).toBeNull();

  device.broken.clear();
  await press('start-retry');

  expect(screen.getByTestId('proof-screen')).toBeTruthy();
});

it('tapping 2 minutes hands the native side the alarm, a row for today and the chosen sound', async () => {
  await open();
  device.picked = 'content://picked';
  await press('choose-sound');
  at(24, 14, 10);

  await press('reminder-2');

  const payload = sent();
  const alarm = payload.alarms.filter((a) => a.kind === 'task').at(-1);
  expect(payload.version).toBe(1);
  expect(alarm).toMatchObject({ title: 'Water the plants', when: { wall: '2026-12-24T14:12' } });
  const today = payload.snapshot.days[0];
  expect(today?.day).toBe('2026-12-24');
  expect(today?.rows).toContainEqual(
    expect.objectContaining({
      taskId: alarm?.taskId,
      title: 'Water the plants',
      meta: '2:12 PM',
    }),
  );
  expect(payload.sounds.packId).toBe(PACK);
  expect(Object.keys(payload.sounds.byState).sort()).toEqual(STATES);
  expect(Object.values(payload.sounds.byState)).toContainEqual({
    kind: 'file',
    path: `packs/${PACK}/sounds/${'a'.repeat(64)}.wav`,
    hash: 'a'.repeat(64),
  });
  expect(screen.getByText('Saved. The reminder is due at 2:12:00 PM.')).toBeTruthy();
});

it('use a Crew tone sends the Crew tone of each state', async () => {
  await open();

  await press('use-crew-tone');

  expect(sent().sounds.byState.started).toEqual({ kind: 'crew', name: 'started' });
});

it.each([
  [2, 23, 59, '2026-12-25T00:01'],
  [7, 23, 55, '2026-12-25T00:02'],
  [60, 23, 30, '2026-12-25T00:30'],
])(
  'a %i minute reminder set at %i:%i falls on the next day',
  async (minutes, hours, mins, wall) => {
    await open();
    at(24, hours, mins);

    await press(`reminder-${minutes}`);

    const alarm = sent().alarms.find((a) => a.when.wall === wall && a.kind === 'task');
    expect(alarm).toBeDefined();
    const [today, tomorrow] = sent().snapshot.days;
    expect(today?.rows.map((r) => r.taskId)).not.toContain(alarm?.taskId);
    expect(tomorrow?.rows.map((r) => r.taskId)).toContain(alarm?.taskId);
  },
);

it('a replacement sound takes the place of the old file', async () => {
  await open();
  device.picked = 'content://picked';
  await press('choose-sound');
  device.sound = { digit: 'b' };

  await press('choose-sound');

  expect(soundFiles()).toEqual([`doc/packs/${PACK}/sounds/${'b'.repeat(64)}.wav`]);
  expect(new Set(hashes())).toEqual(new Set(['b'.repeat(64)]));
});

it.each(Object.entries(soundProblemText))(
  'a replacement refused as %s keeps the old file',
  async (problem, words) => {
    await open();
    device.picked = 'content://picked';
    await press('choose-sound');
    const before = soundFiles();
    device.sound = { problem };

    await press('choose-sound');
    expect(screen.getByText(words)).toBeTruthy();
    await press('reminder-2');

    expect(soundFiles()).toEqual(before);
    expect(new Set(hashes())).toEqual(new Set(['a'.repeat(64)]));
    expect(screen.getByText('Replace the sound file')).toBeTruthy();
  },
);

it('a cancelled picker changes nothing and says nothing', async () => {
  await open();
  await press('use-crew-tone');
  const before = device.published.length;

  await press('choose-sound');

  expect(device.published).toHaveLength(before);
  expect(screen.queryByTestId('sound-notice')).toBeNull();
  expect(screen.getByTestId('choose-sound')).toBeEnabled();
});

// Last: it fills the log for good.
it('a few hundred recorded taps list the newest 200, newest first', async () => {
  await open();
  const first = new Date(2026, 11, 23, 23, 58).getTime();
  device.actions = Array.from({ length: 300 }, (_, i) => ({
    id: `00000000-0000-4000-8000-a${String(i).padStart(11, '0')}`,
    seq: i + 1,
    kind: 'complete',
    taskId: '00000000-0000-4000-8000-000000000001',
    at: first + i * 1000,
    tapDay: '2026-12-23',
    from: 'widget',
  }));

  await press('reminder-2');

  expect(screen.getAllByTestId(/^action-\d+$/)).toHaveLength(200);
  expect(screen.getByTestId('action-0').props.accessibilityLabel).toBe(
    'Done, from the widget, Tapped 24 Dec, 12:02:59 AM, Applied 2:10:00 PM',
  );
  expect(screen.getByTestId('action-199').props.accessibilityLabel).toBe(
    'Done, from the widget, Tapped 23 Dec, 11:59:40 PM, Applied 24 Dec, 2:10:00 PM',
  );
}, 60_000);
