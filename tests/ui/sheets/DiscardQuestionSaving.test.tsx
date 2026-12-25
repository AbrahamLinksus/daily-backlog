/** A sheet cannot be left while its save runs, in the real shell (D-59). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { saveFailedText } from '../../../src/domain/text';
import { wait } from '../components/support';
import { hidden, press, sheetsOpen } from '../fakes/shell';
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

type Answer = { task: null; message: string };

/** A save that answers when the test says so. */
function held() {
  let done: (answer: Answer) => void = () => undefined;
  const call = () => new Promise<Answer>((resolve) => (done = resolve));
  const end = async (message: string) => {
    await act(async () => done({ task: null, message }));
    await wait(500);
  };
  return { call, end };
}

async function tryToLeave() {
  await press('sheet-close');
  await back();
  await press('backdrop');
}

const SAVES = [
  {
    name: 'New task',
    action: 'add' as const,
    begin: async () => {
      await addWithText();
      await press('add-submit');
    },
    field: 'add-title',
    text: 'Water the plants',
    sheetsAfter: 1,
  },
  {
    name: 'Task',
    action: 'edit' as const,
    begin: async () => {
      await openTask();
      await type('task-notes', 'Bathroom');
      await press('task-save');
    },
    field: 'task-notes',
    text: 'Bathroom',
    sheetsAfter: 0,
  },
  {
    name: 'Pick a day',
    action: 'schedule' as const,
    begin: async () => {
      await openSheetPick();
      await press(FRIDAY);
      await press('pick-submit');
    },
    field: null,
    text: '',
    sheetsAfter: 0,
  },
];

async function openSheetPick() {
  await openTask();
  await press('task-day');
}

/** Starts a save that waits, and finds that nothing leaves meanwhile. */
async function running(save: (typeof SAVES)[number]) {
  const { services } = await start();
  const slow = held();
  Object.assign(services.actions, { [save.action]: slow.call });
  await save.begin();
  const sheets = sheetsOpen();
  await tryToLeave();
  expect(question()).toBeNull();
  expect(sheetsOpen()).toBe(sheets);
  return { slow, sheets };
}

describe.each(SAVES)('DiscardQuestion while $name saves', (save) => {
  it('DiscardQuestion lets nothing leave, and the save then ends as ever', async () => {
    const { slow, sheets } = await running(save);

    await slow.end('Saved');

    // Pick a day stands on the Task sheet, which stays.
    expect(sheetsOpen()).toBe(save.name === 'Pick a day' ? sheets - 1 : save.sheetsAfter);
    expect(question()).toBeNull();
  });

  it('DiscardQuestion asks again once the save has failed, with the text kept', async () => {
    const { slow, sheets } = await running(save);

    await slow.end(saveFailedText);

    expect(sheetsOpen()).toBe(sheets);
    if (save.field) expect(valueOf(save.field)).toBe(save.text);
    await press('sheet-close');
    expect(question()).toBeTruthy();
  });

  it('DiscardQuestion lets go of a save that never answers', async () => {
    await running(save);

    await wait(10_000);
    await press('sheet-close');

    expect(question()).toBeTruthy();
  });
});

describe('DiscardQuestion and an early tap', () => {
  it('DiscardQuestion takes an answer soon after a tap that came too early', async () => {
    await start();
    await addWithText();
    await fireEvent.press(screen.getByTestId('sheet-close'));
    await wait(300);
    await fireEvent.press(screen.getByTestId('discard-confirm'));
    await wait(200);

    await fireEvent.press(screen.getByTestId('discard-confirm', hidden));

    expect(sheetsOpen()).toBe(0);
  });
});
