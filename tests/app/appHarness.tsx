/** Drives the app as shipped against `fakeDevice`. The test files declare the module mocks. */
import { afterAll, beforeAll, beforeEach, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import App from '../../App';
import { device, files } from './fakeDevice';

export interface Sent {
  version: number;
  alarms: { kind: string; taskId: string | null; title: string; when: { wall?: string } }[];
  snapshot: { days: { day: string; rows: { taskId: string; title: string; meta: string }[] }[] };
  sounds: {
    packId: string;
    byState: Record<string, { kind: string; hash?: string; path?: string }>;
  };
}

export const PACK = '00000000-0000-4000-8000-0000000000f1';
export const STATES = [
  'all_done',
  'given_up',
  'nearly_there',
  'nothing_done',
  'over_halfway',
  'started',
];
export const FAILED = "That didn't save. Try again.";

export const listeners = new Set<(state: AppStateStatus) => void>();

export const settle = () => act(() => jest.advanceTimersByTimeAsync(50));
export const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await settle();
};
export const open = async () => {
  const view = await render(<App />);
  await settle();
  return view;
};
export const comeBack = async () => {
  await act(async () => listeners.forEach((listener) => listener('active')));
  await settle();
};
export const sent = () => JSON.parse(device.published.at(-1) ?? '{}') as Sent;
export const soundFiles = () =>
  [...files.keys()].filter((key) => key.startsWith(`doc/packs/${PACK}/`));
export const hashes = () => Object.values(sent().sounds.byState).map((s) => s.hash);
export const at = (day: number, hours: number, minutes: number, seconds = 0) =>
  jest.setSystemTime(new Date(2026, 11, day, hours, minutes, seconds));

/** Call once in each test file. */
export function setUpApp(): void {
  beforeAll(() => {
    jest.useFakeTimers({
      now: new Date(2026, 11, 24, 14, 10),
      doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'],
    });
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      listeners.add(listener as (state: AppStateStatus) => void);
      return { remove: () => void listeners.delete(listener as (state: AppStateStatus) => void) };
    });
  });
  afterAll(() => void jest.useRealTimers());
  beforeEach(() => {
    device.broken.clear();
    device.held.length = 0;
    device.picked = null;
    device.sound = { digit: 'a' };
    at(24, 14, 10);
  });
}
