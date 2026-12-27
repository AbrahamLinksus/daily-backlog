/** The key in memory, a new key, and answers that come too late. */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, screen } from '@testing-library/react-native';

import { OldDatabaseGoneError } from '../../../src/domain/errors';
import { changeDatabaseText, connectScreenText } from '../../../src/domain/textSync';
import {
  BACKLOG,
  connectedServices,
  deferred,
  enterKey,
  keyField,
  notionServices,
  open,
  OTHER,
  press,
  spyAnnounce,
} from './connectSetup';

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

/** `connect` is on its way, and ends when the test says so. */
async function connecting() {
  const setup = notionServices();
  const answer = deferred<(typeof BACKLOG)[]>();
  setup.connect.mockImplementation(() => answer.promise);
  const sheet = await open(setup.services);
  await enterKey();
  return { ...sheet, answer };
}

describe('ConnectSheet while connecting', () => {
  it('ConnectSheet takes no typing', async () => {
    await connecting();

    expect(keyField().props.editable).toBe(false);
  });

  it('ConnectSheet keeps no text that still reaches the hidden field', async () => {
    const { answer, unsaved } = await connecting();
    // As a paste that Android delivers late: past `editable`.
    await act(async () => keyField().props.onChangeText('test-key'));

    await act(async () => answer.resolve([BACKLOG, OTHER]));

    expect(unsaved).toHaveBeenLastCalledWith(false);
  });
});

const GONE = changeDatabaseText.oldGoneTitle;

describe('ConnectSheet with a new key', () => {
  it('ConnectSheet looks again for a database it had found gone', async () => {
    const { services, choose } = connectedServices();
    choose.mockRejectedValueOnce(new OldDatabaseGoneError(0));
    await open(services);
    await press('connect-change-database');
    await enterKey();
    await press('connect-database-1');
    await press('connect-change-confirm');
    await press('connect-gone-cancel');
    await press('connect-other-key');
    await enterKey('test-key-2');

    await press('connect-database-1');

    expect(screen.getByText(changeDatabaseText.body)).toBeTruthy();
    expect(screen.queryByText(GONE)).toBeNull();
  });

  it('ConnectSheet says that a key without the database in use is not saved', async () => {
    const { services, connect } = connectedServices();
    connect.mockResolvedValue([OTHER]);
    await open(services);
    await press('connect-change-key');

    await enterKey();

    expect(screen.getByRole('alert')).toHaveTextContent(
      connectScreenText.keyCannotSee(BACKLOG.name),
    );
  });
});

describe('ConnectSheet when a choice ends late', () => {
  it('ConnectSheet says nothing about one that ends after it is closed', async () => {
    const { services, choose } = notionServices();
    const answer = deferred<{ count: number }>();
    choose.mockImplementation(() => answer.promise);
    const announce = spyAnnounce();
    const { unmount, toast } = await open(services);
    await enterKey();
    await press('connect-database-0');
    announce.mockClear();

    await unmount();
    await act(async () => answer.resolve({ count: 16 }));

    expect(announce).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('ConnectSheet database buttons', () => {
  it('ConnectSheet names them by their place, not by their ID', async () => {
    await open(notionServices().services);

    await enterKey();

    expect(screen.getByTestId('connect-database-0')).toBeTruthy();
    expect(screen.getByTestId('connect-database-1')).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toContain(BACKLOG.id);
  });
});
