/** An answer goes only to the question the owner saw, and is told as it went (D-88). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import type { SyncState } from '../../../src/domain/settings';
import { syncText } from '../../../src/domain/textSync';
import { jobsOf } from '../../../src/ui/hooks/syncJobs';
import { wait } from '../components/support';
import type { FakeServices } from '../fakes/fakeServices';
import { becomes, connected, held, openSettings, press } from './setup';

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<typeof import('../reanimatedMock')>('../reanimatedMock').reanimated,
);

const asks = (count: number) => `Notion returned no tasks. Remove the ${count} on this phone?`;
const NOT_REMOVED = 'Nothing was removed. Try again.';
const NOT_SAVED = "That didn't save. Try again.";

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

function asking(state: SyncState = { kind: 'ask_empty', count: 16 }) {
  const services = connected(state);
  services.unsent = { waiting: 0, failed: 0, asked: 16 };
  const answer = jest.fn(services.sync.answerEmpty);
  services.sync.answerEmpty = answer;
  return { services, answer };
}

const counts = (services: FakeServices, count: number) => {
  services.unsent = { ...services.unsent, asked: count };
};

const tap = (testID: string) => fireEvent.press(screen.getByTestId(testID));

describe('while a sync runs', () => {
  it('the question takes no answer and says Syncing', async () => {
    const { services, answer } = asking();
    const sync = held<SyncState>({ kind: 'ask_empty', count: 16 });
    services.sync.syncNow = sync.call;
    await openSettings(services);

    await tap('settings-sync');
    await wait(500);
    await tap('sync-remove');
    await wait(500);

    expect(answer).not.toHaveBeenCalled();
    expect(screen.getByTestId('sync-remove')).toBeDisabled();
    expect(screen.getByTestId('sync-keep')).toBeDisabled();
    // The row's word and the question's.
    expect(screen.getAllByText('Syncing')).toHaveLength(2);
    sync.release();
    await wait(0);
    expect(screen.getByTestId('sync-remove')).toBeEnabled();
    expect(screen.queryByText('Syncing')).toBeNull();
  });
});

describe('a count that changes', () => {
  it('takes no tap meant for the old words', async () => {
    const { services, answer } = asking();
    await openSettings(services);

    counts(services, 18);
    await becomes(services, { kind: 'ask_empty', count: 18 });
    await tap('sync-remove');
    await wait(100);

    expect(screen.getByText(asks(18))).toBeTruthy();
    expect(answer).not.toHaveBeenCalled();
    await wait(400);
    await press('sync-remove');
    expect(answer.mock.calls).toEqual([[true, 18]]);
  });
});

describe('a count that has changed by the time of the answer', () => {
  it.each([
    ['sync-remove', NOT_REMOVED],
    ['sync-keep', NOT_SAVED],
  ])('before %s is passed on: it is not, and the new count shows', async (testID, words) => {
    const { services, answer } = asking();
    const { toast } = await openSettings(services);

    // Not yet told to the screen.
    counts(services, 18);
    await press(testID);

    expect(answer).not.toHaveBeenCalled();
    expect(screen.getByText(asks(18))).toBeTruthy();
    expect(toast.mock.calls).toEqual([[words]]);
  });
});

describe('a service that answers `changed`', () => {
  it('makes the question show again with the new count', async () => {
    const { services } = asking();
    services.sync.answerEmpty = async () => {
      counts(services, 3);
      return 'changed';
    };
    const { toast } = await openSettings(services);

    await press('sync-remove');

    expect(screen.getByText(asks(3))).toBeTruthy();
    expect(toast.mock.calls).toEqual([[NOT_REMOVED]]);
  });

  it('says nothing was removed even if the question has ended', async () => {
    const { services } = asking();
    services.sync.answerEmpty = async () => {
      services.unsent = { ...services.unsent, asked: null };
      return 'changed';
    };
    const { toast } = await openSettings(services);

    await press('sync-remove');

    expect(screen.queryByTestId('sync-question')).toBeNull();
    expect(toast.mock.calls).toEqual([[NOT_REMOVED]]);
  });
});

describe('when the changes cannot be read', () => {
  it('before answering: nothing is passed on, and that is said', async () => {
    const { services, answer } = asking();
    const { toast } = await openSettings(services);

    services.sync.pending = () => Promise.reject(new Error('secret detail'));
    await press('sync-remove');

    expect(answer).not.toHaveBeenCalled();
    expect(toast.mock.calls).toEqual([[NOT_REMOVED]]);
  });

  it.each(['sync-remove', 'sync-keep'])(
    'after %s worked: nothing is claimed to have failed',
    async (testID) => {
      const { services } = asking();
      services.sync.answerEmpty = async () => {
        services.sync.pending = () => Promise.reject(new Error('secret detail'));
        return 'done';
      };
      const { toast } = await openSettings(services);

      await press(testID);

      expect(toast).not.toHaveBeenCalled();
    },
  );
});

describe('whether a question is open', () => {
  it('goes by the mark once it is read, not by an older `ask_empty`', async () => {
    const { services } = asking();
    services.unsent = { waiting: 0, failed: 0, asked: null };

    await openSettings(services);

    expect(screen.queryByTestId('sync-question')).toBeNull();
  });

  it('goes by the state until the mark is read', async () => {
    const { services } = asking();
    services.sync.pending = () => new Promise(() => {});

    await openSettings(services);

    expect(screen.getByText(asks(16))).toBeTruthy();
  });

  it('never asks about 0 tasks', async () => {
    const { services } = asking({ kind: 'offline', since: 0 });
    counts(services, 0);

    await openSettings(services);

    expect(screen.queryByTestId('sync-question')).toBeNull();
  });
});

describe('while Keep waits for the sync after it', () => {
  /** The answer is given, its state saved, and its sync not over. */
  async function keeping() {
    const { services } = asking();
    const sync = held<'done'>('done');
    services.sync.answerEmpty = sync.call;
    const syncNow = jest.fn(services.sync.syncNow);
    services.sync.syncNow = syncNow;
    await openSettings(services);
    await press('sync-keep');
    await becomes(services, { kind: 'read_failed' });
    return { services, syncNow };
  }

  it('Settings says Syncing, not that Notion could not be read', async () => {
    await keeping();

    expect(screen.queryByText(syncText.readFailed)).toBeNull();
    // The row's word and the question's.
    expect(screen.getAllByText('Syncing')).toHaveLength(2);
  });

  it('Sync now starts no sync, which would bring the question back', async () => {
    const { services, syncNow } = await keeping();

    await press('settings-sync');

    await expect(jobsOf(services.sync).syncNow()).resolves.toBeNull();
    expect(syncNow).not.toHaveBeenCalled();
  });
});
