/** Which sheets the discard question is asked about, and when it is not (D-59). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { press, sheetsOpen } from '../fakes/shell';
import { resetMotion } from '../reanimatedMock';
import {
  addWithText,
  back,
  FRIDAY,
  openTask,
  question,
  start,
  type,
  valueOf,
} from './discardSetup';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('../reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
}));
jest.mock('../../../src/ui/today/TodayScreen', () => ({
  TodayScreen: () =>
    jest.requireActual<typeof import('../fakes/standIns')>('../fakes/standIns').TodayStandIn(),
}));

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('DiscardQuestion on the Task sheet', () => {
  it('DiscardQuestion asks about changed text, and Discard saves nothing', async () => {
    const { edit } = await start();
    await openTask();
    await type('task-notes', 'Bathroom');

    await press('sheet-close');
    await press('discard-confirm');

    expect(sheetsOpen()).toBe(0);
    expect(edit).not.toHaveBeenCalled();
  });

  it('DiscardQuestion does not ask once the text is typed back', async () => {
    await start();
    await openTask();
    await type('task-title', 'Call the roofer');
    await type('task-title', 'Call the plumber');

    await back();

    expect(sheetsOpen()).toBe(0);
  });

  it('DiscardQuestion is not asked when Save closes the sheet', async () => {
    await start();
    await openTask();
    await type('task-notes', 'Bathroom');

    await press('task-save');

    expect(sheetsOpen()).toBe(0);
    expect(question()).toBeNull();
  });
});

describe('DiscardQuestion and a sheet over the Task sheet', () => {
  it('DiscardQuestion keeps the text through Pick a day and back', async () => {
    await start();
    await openTask();
    await type('task-notes', 'Bathroom');

    await press('task-day');
    await press('sheet-close');

    expect(question()).toBeNull();
    expect(valueOf('task-notes')).toBe('Bathroom');
  });

  it('DiscardQuestion asks about a chosen day, and keeps the Task text either way', async () => {
    await start();
    await openTask();
    await type('task-notes', 'Bathroom');
    await press('task-day');
    await press(FRIDAY);

    await back();
    expect(question()).toBeTruthy();
    await press('discard-confirm');

    expect(sheetsOpen()).toBe(1);
    expect(valueOf('task-notes')).toBe('Bathroom');
  });
});

describe('DiscardQuestion when the sheet over it saves or deletes', () => {
  it('DiscardQuestion is not asked when Schedule closes Pick a day', async () => {
    await start();
    await openTask();
    await press('task-day');
    await press(FRIDAY);

    await press('pick-submit');

    expect(question()).toBeNull();
    expect(sheetsOpen()).toBe(1);
  });

  it('DiscardQuestion keeps the text through Delete and Cancel, and Delete never asks', async () => {
    const { remove } = await start();
    await openTask();
    await type('task-notes', 'Bathroom');
    await press('task-delete');
    await back();
    expect(valueOf('task-notes')).toBe('Bathroom');

    await press('task-delete');
    await press('delete-confirm');

    expect(remove).toHaveBeenCalled();
    expect(sheetsOpen()).toBe(0);
  });
});

describe('DiscardQuestion on New task', () => {
  it('DiscardQuestion is not asked after Add', async () => {
    await start();
    await addWithText();
    await press(`add-submit`);

    await press('sheet-close');

    expect(sheetsOpen()).toBe(0);
  });

  it('DiscardQuestion asks about a chosen day alone', async () => {
    await start();
    await press('add-task');
    await press('add-plan');
    await press(FRIDAY);

    await press('sheet-close');

    expect(question()).toBeTruthy();
  });
});
