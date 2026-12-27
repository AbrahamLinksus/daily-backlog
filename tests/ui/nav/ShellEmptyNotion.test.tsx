/** The empty Notion question read aloud in the whole app: Today, Backlog and Settings (D-94). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import type { SyncState } from '../../../src/domain/settings';
import { Root } from '../../../src/ui/Root';
import { wait } from '../components/support';
import type { FakeServices } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';
import { modal, press } from '../fakes/shell';
import { resetMotion } from '../reanimatedMock';
import { packServices } from '../sheets/charactersSetup';

type Mocks = typeof import('../reanimatedMock');

const NARROW = { width: 390, height: 844, scale: 2, fontScale: 1 };
const WIDE = { width: 1200, height: 800, scale: 1, fontScale: 1 };
let mockWindow = NARROW;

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
  default: () => mockWindow,
}));

const LINE = 'Notion returned no tasks. Answer in Backlog.';
const QUESTION = 'Notion returned no tasks. Remove the 16 on this phone?';
const ID = 'today-empty-notion';

let services: FakeServices;
let said: ReturnType<typeof spyOnReader>;

const spyOnReader = () => jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
/** Only what is about the question: sheets and toasts speak too. */
const heard = () => said.mock.calls.flat().filter((words) => words.startsWith('Notion returned'));

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
  mockWindow = NARROW;
  services = packServices();
  services.store.settings.sync = { kind: 'ok', at: 0 };
  fakePhone();
  said = spyOnReader();
  said.mockClear();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const app = () => <Root open={async () => services} />;

async function start() {
  const drawn = await render(app());
  await wait(500);
  return drawn;
}

/** As a sync does that finds Notion empty. */
function asks() {
  const state: SyncState = { kind: 'ask_empty', count: 16 };
  services.unsent = { ...services.unsent, asked: 16 };
  services.store.settings.sync = state;
  services.store.change([...services.store.tasks]);
  return state;
}

const closeSheet = async () => {
  await act(async () => modal()?.props.onRequestClose());
  await wait(500);
};

describe('Shell with Settings open over Today', () => {
  it('says the question that Sync now opens, not the line, and no more on closing', async () => {
    services.sync.syncNow = async () => asks();
    await start();
    await press('today-settings');

    await press('settings-sync');

    expect(screen.getByTestId('sync-question')).toBeTruthy();
    expect(heard()).toEqual([QUESTION]);
    await closeSheet();
    expect(screen.getByTestId(ID)).toBeTruthy();
    expect(heard()).toEqual([QUESTION]);
  });

  it('says the question also after the line was heard', async () => {
    asks();
    await start();
    expect(heard()).toEqual([LINE]);

    await press('today-settings');

    expect(heard()).toEqual([LINE, QUESTION]);
  });
});

describe('Shell with a sheet that does not ask', () => {
  it('says the line only once the sheet has closed', async () => {
    await start();
    await press('add-task');

    await act(async () => void asks());
    await wait(500);
    expect(heard()).toEqual([]);
    await closeSheet();

    expect(heard()).toEqual([LINE]);
  });
});

describe('Shell in columns', () => {
  it('says the question once, and never the line', async () => {
    mockWindow = WIDE;

    asks();
    await start();
    await act(async () => void asks());

    expect(screen.queryByTestId(ID)).toBeNull();
    expect(heard()).toEqual([QUESTION]);
  });
});

describe('Shell that changes its width', () => {
  it('made narrow shows the line without saying it, and says nothing when wide again', async () => {
    mockWindow = WIDE;
    asks();
    const { rerender } = await start();

    mockWindow = NARROW;
    await rerender(app());
    // A change to the store draws Today again.
    await act(async () => void asks());
    expect(screen.getByTestId(ID)).toBeTruthy();
    mockWindow = WIDE;
    await rerender(app());
    await act(async () => void asks());

    expect(screen.queryByTestId(ID)).toBeNull();
    expect(heard()).toEqual([QUESTION]);
  });

  it('made wide after the line says the question that now stands there', async () => {
    asks();
    const { rerender } = await start();

    mockWindow = WIDE;
    await rerender(app());
    await act(async () => void asks());

    expect(screen.getByTestId('sync-question')).toBeTruthy();
    expect(heard()).toEqual([LINE, QUESTION]);
  });
});
