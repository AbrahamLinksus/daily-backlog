/** A second key without the database in use, and the question while changes wait (T-94). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { screen } from '@testing-library/react-native';

import { changeDatabaseText, connectScreenText } from '../../../src/domain/textSync';
import { BACKLOG, OTHER, connectedServices, enterKey, open, press } from './connectSetup';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('ConnectSheet with a second key that cannot see the database in use', () => {
  it('ConnectSheet says so again', async () => {
    const { services, connect } = connectedServices();
    connect.mockResolvedValue([OTHER]);
    await open(services);
    await press('connect-change-key');
    await enterKey();
    await press('connect-other-key');

    await enterKey('test-key-2');

    expect(screen.getByRole('alert')).toHaveTextContent(
      connectScreenText.keyCannotSee(BACKLOG.name),
    );
  });
});

/** Connected or not as given, two changes waiting, and a tap on the other database. */
async function pickOtherWith(
  kind: 'ok' | 'offline' | 'no_access' | 'not_connected',
  asked: number | null = null,
) {
  const fake = connectedServices();
  const { services } = fake;
  services.unsent = { waiting: 1, failed: 1, asked };
  await open(services);
  await press('connect-change-database');
  await enterKey();
  const states = {
    ok: { kind, at: 0 },
    offline: { kind, since: 0 },
    no_access: { kind },
    not_connected: { kind },
  };
  services.store.settings.sync = states[kind] as typeof services.store.settings.sync;
  await press('connect-database-1');
  return fake;
}

describe('ConnectSheet changing database while changes wait', () => {
  it.each(['ok', 'offline'] as const)(
    'ConnectSheet says while %s that they must be sent, and asks nothing',
    async (kind) => {
      const { choose } = await pickOtherWith(kind);

      expect(screen.getByRole('alert')).toHaveTextContent(changeDatabaseText.unsent(2));
      expect(screen.queryByTestId('connect-change-confirm')).toBeNull();
      expect(choose).not.toHaveBeenCalled();
    },
  );

  it('ConnectSheet names the open question, as Sync now would send nothing', async () => {
    await pickOtherWith('ok', 16);

    expect(screen.getByRole('alert')).toHaveTextContent(changeDatabaseText.unsentAsked(2));
    expect(screen.queryByTestId('connect-change-confirm')).toBeNull();
  });

  // The old database may be gone, and only `choose` can tell: the question says both.
  it.each(['no_access', 'not_connected'] as const)(
    'ConnectSheet asks while %s, and says first that they may have to be sent',
    async (kind) => {
      await pickOtherWith(kind);

      expect(screen.getByText(changeDatabaseText.bodyWaiting(2))).toBeTruthy();
      expect(screen.getByTestId('connect-change-confirm')).toBeTruthy();
    },
  );
});
