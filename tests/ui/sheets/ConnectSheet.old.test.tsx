/** What can be wrong with the database in use while changing from it (D-92). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { screen } from '@testing-library/react-native';

import {
  OldColumnError,
  OldDatabaseBackError,
  OldDatabaseGoneError,
  OldDatabaseRefusedError,
  UnsentChangesError,
} from '../../../src/domain/errors';
import {
  changeDatabaseText,
  connectScreenText,
  connectText,
  disconnectText,
} from '../../../src/domain/textSync';
import { connectedServices, enterKey, keyField, open, OTHER, press } from './connectSetup';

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

const pickOther = () => press(`connect-database-${OTHER.id}`);

/** Connected, at the list, with the yes to the usual question about to fail with `error`. */
async function changeFails(error: Error, setup = connectedServices()) {
  setup.choose.mockRejectedValueOnce(error);
  await open(setup.services);
  await press('connect-change-database');
  await enterKey();
  await pickOther();
  await press('connect-change-confirm');
  return setup;
}

describe('ConnectSheet with an old database that cannot be left', () => {
  it.each([
    ['a refused key', new OldDatabaseRefusedError('/q'), connectScreenText.oldRefused],
    ['a missing column', new OldColumnError('Day'), connectText.oldMissingColumn('Day')],
    ['a database that is back', new OldDatabaseBackError(), connectScreenText.oldBack],
  ])('ConnectSheet says %s in its own words', async (_, error, words) => {
    await changeFails(error);

    expect(screen.getByRole('alert')).toHaveTextContent(words);
  });

  it('ConnectSheet offers Disconnect for a refused key, which leads to the key field', async () => {
    const { disconnect } = await changeFails(new OldDatabaseRefusedError('/q'));

    await press('connect-disconnect');
    await press('connect-disconnect-confirm');

    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(keyField()).toBeTruthy();
  });

  it('ConnectSheet does not say Sync now for changes held by a refused key', async () => {
    const setup = connectedServices();
    setup.services.store.settings.sync = { kind: 'no_access' };

    await changeFails(new UnsentChangesError(2, false), setup);

    expect(screen.getByRole('alert')).toHaveTextContent(connectScreenText.unsentRefused(2));
    expect(screen.queryByText(/Sync now/)).toBeNull();
    expect(screen.getByTestId('connect-disconnect')).toBeTruthy();
    expect(screen.getByTestId('connect-other-key')).toBeTruthy();
  });

  it('ConnectSheet says Sync now for changes that Sync now can send', async () => {
    await changeFails(new UnsentChangesError(2, false));

    expect(screen.getByRole('alert')).toHaveTextContent(changeDatabaseText.unsent(2));
    expect(screen.queryByTestId('connect-disconnect')).toBeNull();
  });
});

describe('ConnectSheet disconnecting with a refused key', () => {
  it('ConnectSheet names a new key, not Sync now, as the way to send changes', async () => {
    const { services } = connectedServices();
    services.store.settings.sync = { kind: 'no_access' };
    services.unsent = { waiting: 1, failed: 0, asked: null };
    await open(services);

    await press('connect-disconnect');

    expect(screen.getByText(connectScreenText.disconnectRefused(1))).toBeTruthy();
    expect(screen.queryByText(/Sync now/)).toBeNull();
  });

  it('ConnectSheet keeps the usual words when nothing waits', async () => {
    const { services } = connectedServices();
    services.store.settings.sync = { kind: 'no_access' };
    await open(services);

    await press('connect-disconnect');

    expect(screen.getByText(disconnectText.body(0))).toBeTruthy();
  });
});

describe('ConnectSheet once it knows the old database is gone', () => {
  it('ConnectSheet does not ask again that the tasks will be replaced', async () => {
    await changeFails(new OldDatabaseGoneError(0));
    await press('connect-gone-cancel');

    await pickOther();

    expect(screen.getByText(changeDatabaseText.oldGoneTitle)).toBeTruthy();
    expect(screen.queryByText(changeDatabaseText.body)).toBeNull();
  });

  it('ConnectSheet asks the usual question again once the database is back', async () => {
    const setup = connectedServices();
    setup.choose.mockRejectedValueOnce(new OldDatabaseGoneError(0));
    await changeFails(new OldDatabaseBackError(), setup);
    await press('connect-gone-confirm');

    await pickOther();

    expect(screen.getByText(changeDatabaseText.body)).toBeTruthy();
  });

  it('ConnectSheet asks the usual question for the next change after keeping all', async () => {
    await changeFails(new OldDatabaseGoneError(0));
    await press('connect-gone-confirm');

    await press('connect-change-database');
    await enterKey();
    await press('connect-database-00000000-0000-4000-8000-000000000101');

    expect(screen.getByText(changeDatabaseText.body)).toBeTruthy();
  });
});
