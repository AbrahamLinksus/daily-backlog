/** The line on Today that points to the open question about an empty Notion (D-94). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import type { SyncState } from '../../../src/domain/settings';
import { jobsOf } from '../../../src/ui/hooks/syncJobs';
import { colors, rowTextShadow } from '../../../src/ui/theme/tokens';
import { followMotion, styleOf, wait } from '../components/support';
import type { FakeServices } from '../fakes/fakeServices';
import { resetMotion } from '../reanimatedMock';
import { show as showBacklog } from '../screens/backlogSupport';
import { held } from '../sync/setup';
import {
  day,
  nav,
  planned,
  press,
  scrollTo,
  show,
  tickId,
  todayServices,
  YESTERDAY,
} from './harness';

type Mocks = typeof import('../reanimatedMock');

let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };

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

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  resetMotion();
  followMotion();
  mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
});
afterEach(() => {
  jest.useRealTimers();
});

const ASKED: SyncState = { kind: 'ask_empty', count: 16 };

function services(state: SyncState, asked: number | null, tasks = day(0, 2)) {
  const made = todayServices(tasks);
  made.store.settings.sync = state;
  made.unsent = { waiting: 0, failed: 0, asked };
  made.sync.answerEmpty = jest.fn(made.sync.answerEmpty);
  return made;
}

/** As after a sync or an answer: the mark is saved and the store tells its listeners. */
async function marks(made: FakeServices, asked: number | null) {
  made.unsent = { ...made.unsent, asked };
  await act(async () => made.store.change([...made.store.tasks]));
}

const wide = () => {
  mockWindow = { width: 1200, height: 800, scale: 1, fontScale: 1 };
};

const spoken = () => {
  const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  said.mockClear();
  return said;
};

describe('the empty Notion line on Today', () => {
  it('shows while the question is open, readable and high enough, without its answers', async () => {
    await show(services(ASKED, 16));

    expect(screen.getByRole('button', { name: LINE })).toBeTruthy();
    expect(screen.getByText(LINE)).toHaveStyle({
      ...rowTextShadow,
      color: colors.text,
      textDecorationLine: 'underline',
    });
    expect(styleOf(`${ID}-face`)).toMatchObject({ minHeight: 48, flexGrow: 0 });
    expect(screen.queryByTestId('sync-keep')).toBeNull();
    expect(screen.queryByTestId('sync-remove')).toBeNull();
  });

  it('stands above the left-over block and the list', async () => {
    await show(services(ASKED, 16, [planned(1), planned(2, {}, YESTERDAY)]));

    const drawn = JSON.stringify(screen.toJSON());
    const at = [ID, 'left-over', 'today-list'].map((id) => drawn.indexOf(`"testID":"${id}"`));

    expect(at[0]).toBeGreaterThan(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
});

describe('the empty Notion line and Backlog', () => {
  it('opens Backlog when tapped, and answers nothing itself', async () => {
    const made = services(ASKED, 16);
    await show(made);
    await wait(500);

    await press(ID);

    expect(jest.mocked(nav.go).mock.calls).toEqual([['backlog']]);
    expect(made.sync.answerEmpty).not.toHaveBeenCalled();
  });

  it('is not there on a wide window, where the question itself is', async () => {
    wide();

    await show(services(ASKED, 16), 492, 750);

    expect(screen.queryByTestId(ID)).toBeNull();
  });
});

describe('when the empty Notion line shows', () => {
  it.each<[string, SyncState, number | null, boolean]>([
    ['no question is open', { kind: 'ok', at: 0 }, null, false],
    ['the mark is gone and the state is older', ASKED, null, false],
    ['Notion is not connected', { kind: 'not_connected' }, 16, false],
    ['offline has replaced the state', { kind: 'offline', since: 0 }, 16, true],
    ['a failed read has replaced the state', { kind: 'read_failed' }, 16, true],
  ])('with %s', async (_name, state, asked, shown) => {
    await show(services(state, asked));

    expect(screen.queryByTestId(ID) !== null).toBe(shown);
  });

  it('goes by the state until the mark is read', async () => {
    const made = services(ASKED, 16);
    made.sync.pending = () => new Promise(() => {});

    await show(made);

    expect(screen.getByTestId(ID)).toBeTruthy();
  });

  it('goes away by itself once the question is answered', async () => {
    const made = services(ASKED, 16);
    made.sync.answerEmpty = async () => {
      made.unsent = { ...made.unsent, asked: null };
      return 'done';
    };
    await show(made);
    expect(screen.getByTestId(ID)).toBeTruthy();

    await act(async () => void jobsOf(made.sync).answer(16, false));
    await wait(500);

    expect(screen.queryByTestId(ID)).toBeNull();
  });
});

describe('the empty Notion line while an answer runs', () => {
  it.each([
    ['works', null, false],
    ['fails', 16, true],
  ])('is gone at once, and after an answer that %s it is right', async (_how, left, shown) => {
    const said = spoken();
    const made = services(ASKED, 16);
    const answer = held<'done'>('done');
    made.sync.answerEmpty = answer.call;
    await show(made);

    await act(async () => void jobsOf(made.sync).answer(16, true));
    await wait(500);
    expect(screen.queryByTestId(ID)).toBeNull();
    made.unsent = { ...made.unsent, asked: left };
    answer.release();
    await wait(500);

    expect(screen.queryByTestId(ID) !== null).toBe(shown);
    expect(said.mock.calls).toEqual([[LINE]]);
  });
});

describe('the empty Notion line and what is around it', () => {
  it('takes no tap the moment it comes up, and neither do the rows it moved', async () => {
    const made = services({ kind: 'ok', at: 0 }, null);
    await show(made);
    await wait(500);

    await marks(made, 16);
    await fireEvent.press(screen.getByTestId(ID));
    await fireEvent.press(screen.getByTestId(tickId(1)));

    expect(nav.go).not.toHaveBeenCalled();
    expect(made.actions.setDone).not.toHaveBeenCalled();
    await wait(500);
    await press(tickId(1));
    expect(made.actions.setDone).toHaveBeenCalledTimes(1);
  });

  it('leaves the scroll effect as it was', async () => {
    const made = services({ kind: 'ok', at: 0 }, null);
    await show(made);
    await scrollTo(200);
    const frame = () =>
      ['character', 'header-block', 'header-words', 'small-header', 'card-solid', 'task-card'].map(
        (id) => styleOf(id),
      );
    const before = frame();

    await marks(made, 16);

    expect(screen.getByTestId(ID)).toBeTruthy();
    expect(frame()).toEqual(before);
  });
});

describe('the empty Notion line read aloud', () => {
  it('is heard once, and leaves the question itself to be heard in Backlog', async () => {
    const said = spoken();
    const made = services(ASKED, 16);
    await show(made);
    await marks(made, 16);
    await screen.unmount();

    await showBacklog(made);
    await wait(500);

    expect(screen.getByText(QUESTION)).toBeTruthy();
    expect(said.mock.calls).toEqual([[LINE], [QUESTION]]);
  });

  it('is not heard again when only the count changes', async () => {
    const said = spoken();
    const made = services(ASKED, 16);
    await show(made);

    await marks(made, 15);

    expect(screen.getByTestId(ID)).toBeTruthy();
    expect(said.mock.calls).toEqual([[LINE]]);
  });

  it('is heard anew for a new question', async () => {
    const said = spoken();
    const made = services({ kind: 'offline', since: 0 }, 16);
    await show(made);

    await marks(made, null);
    await marks(made, 16);

    expect(said.mock.calls).toEqual([[LINE], [LINE]]);
  });
});

describe('the empty Notion line left unsaid', () => {
  it('is not heard after the question was heard in Backlog', async () => {
    const said = spoken();
    const made = services(ASKED, 16);
    await showBacklog(made);
    await wait(500);
    await screen.unmount();

    await show(made);

    expect(screen.getByTestId(ID)).toBeTruthy();
    expect(said.mock.calls).toEqual([[QUESTION]]);
  });

  it('says nothing on a wide window, and leaves the question to Backlog', async () => {
    wide();
    const said = spoken();

    await show(services(ASKED, 16), 492, 750);

    expect(said).not.toHaveBeenCalled();
  });
});
