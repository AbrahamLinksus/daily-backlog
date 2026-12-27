/** The app as shipped over `fakeDevice`: the start, and recorded taps through the real container. */
import { beforeEach, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import App from '../../App';
import { getContainer } from '../../src/app/container';
import { runDrainTask } from '../../src/app/headless';
import { startDrainTriggers } from '../../src/app/triggers';
import { device, files } from './fakeDevice';

type Mocks = typeof import('../ui/reanimatedMock');

const fake = () => jest.requireActual<typeof import('./fakeDevice')>('./fakeDevice');
jest.mock('expo', () => fake().expoModule);
jest.mock('expo-file-system', () => fake().fileSystemModule);
jest.mock('expo-sqlite', () => fake().sqliteModule);
jest.mock('expo/fetch', () => fake().fetchModule);
jest.mock('expo-secure-store', () => fake().secureStoreModule);
// The pictures are native views, which the fake `expo` above does not make.
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock(
  'react-native-worklets',
  () => jest.requireActual<Mocks>('../ui/reanimatedMock').worklets,
);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../ui/reanimatedMock').reanimated,
);

const tap = (n: number) => ({
  id: `00000000-0000-4000-8000-b${String(n).padStart(11, '0')}`,
  seq: n,
  kind: 'snooze',
  taskId: '00000000-0000-4000-8000-000000000001',
  at: 5000,
  tapDay: '2026-12-24',
  from: 'notification',
});

const logged = () =>
  (files.get('doc/log.jsonl')?.text ?? '')
    .split('\n')
    .filter(Boolean)
    .map((line) => (JSON.parse(line) as { event: string }).event);

beforeEach(() => {
  device.broken.clear();
  device.actions = [];
});

// First: the container is built once per file, and this needs a start that fails.
it('App when the database cannot be opened says so and starts on the next try', async () => {
  device.broken.add('openDatabase');
  await render(<App />);
  await waitFor(() => expect(screen.getByText('The app could not start.')).toBeTruthy());
  expect(screen.queryByText(/secret/)).toBeNull();

  device.broken.clear();
  await fireEvent.press(screen.getByTestId('start-retry'));

  await waitFor(() => expect(screen.getByTestId('today-screen')).toBeTruthy());
});

it('the headless task applies a recorded tap once and acknowledges it', async () => {
  device.actions = [tap(1)];

  await runDrainTask(getContainer);
  await runDrainTask(getContainer);

  expect(device.actions).toEqual([]);
  expect(logged().filter((event) => event === 'action')).toHaveLength(1);
});

it('a publish that failed is made good on the next return to the app', async () => {
  let comeBack: (state: string) => void = () => undefined;
  device.broken.add('publish');
  startDrainTriggers(getContainer, {
    addEventListener: (_type, listener) => (comeBack = listener),
  });
  await waitFor(() => expect(logged()).toContain('publish.failed'));
  const before = device.published.length;
  device.actions = [tap(2)];

  device.broken.clear();
  comeBack('active');

  await waitFor(() => expect(device.actions).toEqual([]));
  expect(device.published.length).toBeGreaterThan(before);
});
