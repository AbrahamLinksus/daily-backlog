/** Double taps, running calls and the moment after opening. */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { FRIDAY, open, openEarly, press, SUNDAY } from './taskSheetSetup';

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
  jest.restoreAllMocks();
});

/** A call that waits until the test lets it finish. */
function held() {
  let finish = () => undefined as void;
  const call = () =>
    new Promise<{ task: null; message: string }>((resolve) => {
      finish = () => resolve({ task: null, message: 'Saved' });
    });
  return { call, finish: () => act(async () => finish()) };
}

describe('TaskSheet while a call runs', () => {
  it.each(['task-save', 'task-done'])('TaskSheet acts once on a double tap: %s', async (id) => {
    const { edit, setDone } = await open();

    await fireEvent.press(screen.getByTestId(id));
    await fireEvent.press(screen.getByTestId(id));

    expect(edit.mock.calls.length + setDone.mock.calls.length).toBe(1);
  });

  it('TaskSheet opens nothing and starts nothing else until the save ends', async () => {
    const { edit, setDone, openSheet, close } = await open({ day: FRIDAY });
    const save = held();
    edit.mockImplementation(save.call);

    await press('task-save');
    for (const id of ['task-done', 'task-backlog', 'task-day', 'task-delete']) {
      expect(screen.getByTestId(id)).toBeDisabled();
      await press(id);
    }

    expect(openSheet).not.toHaveBeenCalled();
    expect(setDone).not.toHaveBeenCalled();
    await save.finish();
    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe('TaskSheet just after it opens', () => {
  it('TaskSheet ignores Pick a day, Delete and Clear from the tap that opened it', async () => {
    const { openSheet } = await openEarly({ deadline: SUNDAY });

    for (const id of ['task-day', 'task-delete', 'deadline-clear']) {
      await fireEvent.press(screen.getByTestId(id));
    }

    expect(openSheet).not.toHaveBeenCalled();
    expect(screen.getByText('Sunday 27 Dec')).toBeTruthy();
  });
});
