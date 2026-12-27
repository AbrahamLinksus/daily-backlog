/** The question about an empty Notion, in Settings and on Backlog (LLD §5.3 C). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import type { SyncState } from '../../../src/domain/settings';
import { wait } from '../components/support';
import type { FakeServices } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';
import { show } from '../screens/backlogSupport';
import { becomes, connected, held, openSettings, press } from './setup';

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

const QUESTION = 'Notion returned no tasks. Remove the 16 on this phone?';
const NOT_REMOVED = 'Nothing was removed. Try again.';

beforeEach(() => {
  jest.useFakeTimers();
  fakePhone();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

function asking(state: SyncState = { kind: 'ask_empty', count: 16 }): FakeServices {
  const services = connected(state);
  services.unsent = { waiting: 0, failed: 0, asked: 16 };
  return services;
}

/** The answer ends the question, as `answerEmpty` does when it could. */
function answering(services: FakeServices) {
  const call = jest.fn(async (_remove: boolean, _count: number) => {
    services.unsent = { ...services.unsent, asked: null };
    // Not `becomes`: its `act` would overlap the one that is waiting for this answer.
    services.store.settings.sync = { kind: 'ok', at: 0 };
    services.store.change([]);
    return 'done' as const;
  });
  services.sync.answerEmpty = call;
  return call;
}

const PLACES = [
  ['Settings', openSettings],
  ['Backlog', show],
] as const;

const opened = async (draw: (services: FakeServices) => unknown, services: FakeServices) => {
  await draw(services);
  await wait(500);
};

describe.each(PLACES)('the empty question on %s', (_place, draw) => {
  const open = (services: FakeServices) => opened(draw, services);

  it('says how many tasks it is about and answers nothing by itself', async () => {
    const services = asking();
    const answer = answering(services);

    await open(services);

    expect(screen.getByText(QUESTION)).toBeTruthy();
    expect(answer).not.toHaveBeenCalled();
  });

  it.each([
    ['sync-keep', false],
    ['sync-remove', true],
  ])('answers with %s and goes', async (testID, remove) => {
    const services = asking();
    const answer = answering(services);
    await open(services);

    await press(testID);

    expect(answer.mock.calls).toEqual([[remove, 16]]);
    expect(screen.queryByTestId('sync-question')).toBeNull();
  });
});

describe.each(PLACES)('when the question shows on %s', (_place, draw) => {
  const open = (services: FakeServices) => opened(draw, services);

  it('takes no tap at once when its count changes', async () => {
    const services = asking();
    const answer = answering(services);
    await open(services);

    services.unsent = { ...services.unsent, asked: 18 };
    await becomes(services, { kind: 'ask_empty', count: 18 });
    await fireEvent.press(screen.getByTestId('sync-remove'));
    await wait(100);

    expect(answer).not.toHaveBeenCalled();
  });

  it('stays while offline has replaced the state', async () => {
    const services = asking({ kind: 'offline', since: 0 });

    await open(services);

    expect(screen.getByText(QUESTION)).toBeTruthy();
  });

  it('is not there when no question is open', async () => {
    await open(connected());

    expect(screen.queryByTestId('sync-question')).toBeNull();
  });

  it('is not there once Notion is disconnected', async () => {
    await open(asking({ kind: 'not_connected' }));

    expect(screen.queryByTestId('sync-question')).toBeNull();
  });
});

/** The preset's own mock, so it is cleared of what earlier tests said. */
function spoken() {
  const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  said.mockClear();
  return said;
}

describe('answering the empty question', () => {
  it('answers once for Keep and Remove tapped together, and stays until done', async () => {
    const services = asking();
    const answer = held<'done'>('done');
    services.sync.answerEmpty = answer.call;
    await openSettings(services);

    await fireEvent.press(screen.getByTestId('sync-remove'));
    await fireEvent.press(screen.getByTestId('sync-keep'));
    await wait(500);

    expect(answer.call.mock.calls).toEqual([[true, 16]]);
    expect(screen.getByTestId('sync-keep')).toBeDisabled();
    answer.release();
    await wait(0);
    expect(screen.getByTestId('sync-keep')).toBeEnabled();
  });

  it('keeps its place for a double tap when the answer is quick', async () => {
    const services = asking();
    answering(services);
    await openSettings(services);

    await fireEvent.press(screen.getByTestId('sync-keep'));
    await wait(100);

    expect(screen.getByTestId('sync-keep')).toBeDisabled();
    await wait(400);
    expect(screen.queryByTestId('sync-question')).toBeNull();
  });
});

describe('an answer that does not work', () => {
  it.each([
    ['sync-remove', NOT_REMOVED],
    ['sync-keep', "That didn't save. Try again."],
  ])('says so when %s leaves the question open', async (testID, message) => {
    const services = asking({ kind: 'offline', since: 0 });
    const { toast } = await openSettings(services);

    await press(testID);

    expect(toast.mock.calls).toEqual([[message]]);
    expect(screen.getByText(QUESTION)).toBeTruthy();
  });

  it('says so when the answer throws, and works again', async () => {
    const services = asking();
    services.sync.answerEmpty = () => Promise.reject(new Error('secret detail'));
    const { toast } = await openSettings(services);

    await press('sync-remove');

    expect(toast.mock.calls).toEqual([[NOT_REMOVED]]);
    expect(screen.getByTestId('sync-remove')).toBeEnabled();
  });
});

describe('the empty question read aloud', () => {
  it('is read aloud once, also when Settings is opened again', async () => {
    const said = spoken();
    const services = asking();
    await openSettings(services);
    await becomes(services, { kind: 'offline', since: 0 });
    await screen.unmount();

    await openSettings(services);

    expect(said.mock.calls).toEqual([[QUESTION]]);
  });

  it('is read aloud anew when it comes again after an answer', async () => {
    const said = spoken();
    const services = asking();
    answering(services);
    await openSettings(services);

    await press('sync-keep');
    services.unsent = { waiting: 0, failed: 0, asked: 16 };
    await becomes(services, { kind: 'ask_empty', count: 16 });

    expect(said.mock.calls).toEqual([[QUESTION], [QUESTION]]);
  });
});
