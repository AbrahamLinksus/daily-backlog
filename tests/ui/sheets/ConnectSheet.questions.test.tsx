import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { OldDatabaseGoneError } from '../../../src/domain/errors';
import {
  changeDatabaseText,
  connectText,
  disconnectText,
  syncText,
} from '../../../src/domain/textSync';
import { wait } from '../components/support';
import {
  BACKLOG,
  connectedServices,
  deferred,
  enterKey,
  keyField,
  open,
  OTHER,
  press,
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

describe('ConnectSheet when connected', () => {
  it('ConnectSheet shows the database and the count and no key field', async () => {
    await open(connectedServices().services);

    expect(screen.getByText('Connected, 16 tasks')).toBeTruthy();
    expect(screen.getByText('Backlog')).toBeTruthy();
    expect(screen.queryByTestId('connect-key')).toBeNull();
  });

  it('ConnectSheet names what is wrong with the sync', async () => {
    const { services } = connectedServices();
    services.store.settings.sync = { kind: 'no_access' };

    await open(services);

    expect(screen.getByText(syncText.noAccess)).toBeTruthy();
  });

  it('ConnectSheet says that it could not be read and reads again', async () => {
    const { services } = connectedServices();
    services.store.broken = true;
    await open(services);
    expect(screen.getByRole('alert')).toHaveTextContent(connectText.failed);

    services.store.broken = false;
    await press('connect-retry');

    expect(screen.getByText('Connected, 16 tasks')).toBeTruthy();
  });
});

describe('ConnectSheet changing the key', () => {
  it('ConnectSheet changes the key and stays on the same database without a question', async () => {
    const { services, choose } = connectedServices();
    await open(services);

    await press('connect-change-key');
    await enterKey();

    expect(choose).toHaveBeenCalledWith(BACKLOG);
    expect(screen.getByText('Connected, 16 tasks')).toBeTruthy();
  });

  it('ConnectSheet lists the databases when the new key does not see the one in use', async () => {
    const { services, connect, choose } = connectedServices();
    connect.mockResolvedValue([OTHER]);
    await open(services);

    await press('connect-change-key');
    await enterKey();

    expect(choose).not.toHaveBeenCalled();
    expect(screen.getByText(connectText.pickDatabase)).toBeTruthy();
  });
});

const askToChange = async () => {
  await press('connect-change-database');
  await enterKey();
  await press(`connect-database-${OTHER.id}`);
};

describe('ConnectSheet changing the database', () => {
  it('ConnectSheet asks first, and Cancel changes nothing', async () => {
    const { services, choose } = connectedServices();
    await open(services);

    await askToChange();
    expect(screen.getByText(changeDatabaseText.title)).toBeTruthy();
    expect(screen.getByText(changeDatabaseText.body)).toBeTruthy();
    await press('connect-change-cancel');

    expect(choose).not.toHaveBeenCalled();
    expect(screen.getByText(connectText.pickDatabase)).toBeTruthy();
  });

  it('ConnectSheet changes after the yes', async () => {
    const { services, choose } = connectedServices();
    await open(services);
    await askToChange();

    await press('connect-change-confirm');

    expect(choose).toHaveBeenCalledWith(OTHER);
    expect(screen.getByText('Chores')).toBeTruthy();
  });
});

describe('ConnectSheet before it changes', () => {
  it('ConnectSheet asks before changing also after a disconnect', async () => {
    const { services, choose } = connectedServices();
    services.store.settings.sync = { kind: 'not_connected' };
    await open(services);

    await enterKey();
    await press(`connect-database-${OTHER.id}`);

    expect(screen.getByText(changeDatabaseText.title)).toBeTruthy();
    expect(choose).not.toHaveBeenCalled();
  });

  it('ConnectSheet does not take the second tap of a double tap as the yes', async () => {
    const { services, choose } = connectedServices();
    await open(services);
    await press('connect-change-database');
    await enterKey();
    await fireEvent.press(screen.getByTestId(`connect-database-${OTHER.id}`));
    await wait(100);

    await fireEvent.press(screen.getByTestId('connect-change-confirm'));

    expect(choose).not.toHaveBeenCalled();
  });
});

describe('ConnectSheet with an old database that is gone', () => {
  it('ConnectSheet asks again for a database that is gone and keeps all only on yes', async () => {
    const { services, choose } = connectedServices();
    choose.mockRejectedValueOnce(new OldDatabaseGoneError(1));
    await open(services);
    await askToChange();

    await press('connect-change-confirm');
    expect(screen.getByText(changeDatabaseText.oldGoneTitle)).toBeTruthy();
    expect(screen.getByText(changeDatabaseText.oldGoneBody(1))).toBeTruthy();
    expect(choose).toHaveBeenCalledTimes(1);
    await press('connect-gone-confirm');

    expect(choose).toHaveBeenLastCalledWith(OTHER, { keepAll: true });
    expect(screen.getByText('Chores')).toBeTruthy();
  });

  it('ConnectSheet keeps everything as it was on Cancel to a gone database', async () => {
    const { services, choose } = connectedServices();
    choose.mockRejectedValueOnce(new OldDatabaseGoneError(0));
    await open(services);
    await askToChange();
    await press('connect-change-confirm');

    await press('connect-gone-cancel');

    expect(choose).toHaveBeenCalledTimes(1);
    expect(screen.getByText(connectText.pickDatabase)).toBeTruthy();
  });
});

describe('ConnectSheet disconnecting', () => {
  it('ConnectSheet asks first, with the count of unsent changes, and Cancel keeps all', async () => {
    const { services, disconnect } = connectedServices();
    services.unsent = { waiting: 2, failed: 1, asked: null };
    await open(services);

    await press('connect-disconnect');
    expect(screen.getByText(disconnectText.title)).toBeTruthy();
    expect(screen.getByText(disconnectText.body(3))).toBeTruthy();
    await press('connect-disconnect-cancel');

    expect(disconnect).not.toHaveBeenCalled();
    expect(screen.getByText('Connected, 16 tasks')).toBeTruthy();
  });

  it('ConnectSheet disconnects once after the yes and offers the key field', async () => {
    const { services, disconnect } = connectedServices();
    const answer = deferred<void>();
    disconnect.mockImplementation(async () => {
      services.store.settings.sync = { kind: 'not_connected' };
      await answer.promise;
    });
    const { toast } = await open(services);
    await press('connect-disconnect');

    await press('connect-disconnect-confirm');
    await press('connect-disconnect-confirm');
    answer.resolve();
    await wait(0);

    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(toast.mock.calls).toEqual([[disconnectText.done]]);
    expect(keyField()).toBeTruthy();
  });
});

describe('ConnectSheet when a disconnect goes wrong', () => {
  it('ConnectSheet says so when the disconnect fails', async () => {
    const { services, disconnect } = connectedServices();
    disconnect.mockRejectedValue(new Error('secret detail'));
    const { toast } = await open(services);
    await press('connect-disconnect');

    await press('connect-disconnect-confirm');

    expect(screen.getByRole('alert')).toHaveTextContent(connectText.failed);
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('ConnectSheet after a disconnect has happened', () => {
  it('ConnectSheet counts a disconnect that only failed afterwards as done', async () => {
    const { services, disconnect } = connectedServices();
    disconnect.mockImplementation(async () => {
      services.store.settings.sync = { kind: 'not_connected' };
      throw new Error('publish failed');
    });
    const { toast } = await open(services);
    await press('connect-disconnect');

    await press('connect-disconnect-confirm');

    expect(toast).toHaveBeenCalledWith(disconnectText.done);
    expect(keyField()).toBeTruthy();
  });

  it('ConnectSheet says nothing about a disconnect that ends after it is closed', async () => {
    const { services, disconnect } = connectedServices();
    const answer = deferred<void>();
    disconnect.mockImplementation(() => answer.promise);
    const { toast, unmount } = await open(services);
    await press('connect-disconnect');
    await press('connect-disconnect-confirm');

    await unmount();
    await wait(0);
    answer.resolve();
    await wait(0);

    expect(toast).not.toHaveBeenCalled();
  });
});
