import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import {
  MissingColumnError,
  NoAccessError,
  NotionBusyError,
  NotionOfflineError,
  UnsentChangesError,
} from '../../../src/domain/errors';
import { changeDatabaseText, connectText, syncText } from '../../../src/domain/textSync';
import { wait } from '../components/support';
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

describe('ConnectSheet the first time', () => {
  it('ConnectSheet connects with the key, the database and "Connected, 16 tasks"', async () => {
    const { services, connect, choose } = notionServices();
    const announce = spyAnnounce();
    await open(services);

    await enterKey();
    expect(screen.getByText(connectText.pickDatabase)).toBeTruthy();
    await press(`connect-database-${BACKLOG.id}`);

    expect(connect).toHaveBeenCalledWith('test-key');
    expect(choose).toHaveBeenCalledWith(BACKLOG);
    expect(screen.getByText('Connected, 16 tasks')).toBeTruthy();
    expect(screen.getByText('Backlog')).toBeTruthy();
    expect(announce.mock.calls.filter(([words]) => words === 'Connected, 16 tasks')).toHaveLength(
      1,
    );
    expect(announce.mock.calls.filter(([words]) => words === 'Connecting')).toHaveLength(2);
  });

  it('ConnectSheet hides the key and asks no keyboard or password app to remember it', async () => {
    await open(notionServices().services);

    expect(keyField().props).toMatchObject({
      secureTextEntry: true,
      autoCorrect: false,
      spellCheck: false,
      autoCapitalize: 'none',
      autoComplete: 'off',
      importantForAutofill: 'no',
      textContentType: 'none',
    });
    expect(keyField().props.accessibilityLabel).toBe(connectText.keyField);
  });
});

describe('ConnectSheet taking the key', () => {
  it('ConnectSheet takes a key pasted with spaces and line breaks around it', async () => {
    const { services, connect } = notionServices();
    await open(services);

    await enterKey('  \ntest-key \n');

    expect(connect).toHaveBeenCalledWith('test-key');
  });

  it('ConnectSheet does nothing for an empty field', async () => {
    const { services, connect } = notionServices();
    await open(services);

    await enterKey('   ');

    expect(connect).not.toHaveBeenCalled();
  });
});

describe('ConnectSheet with the key after use', () => {
  it('ConnectSheet clears the key as soon as it is used', async () => {
    const { services, connect } = notionServices();
    connect.mockImplementation(() => deferred<never[]>().promise);
    await open(services);

    await enterKey();

    expect(keyField().props.value).toBe('');
  });

  it('ConnectSheet clears the key when the app goes to the background', async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      listeners.push(listener as (state: AppStateStatus) => void);
      return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
    });
    const { unsaved } = await open(notionServices().services);
    await fireEvent.changeText(keyField(), 'test-key');
    expect(unsaved).toHaveBeenLastCalledWith(true);

    await act(async () => listeners.forEach((listener) => listener('background')));

    expect(keyField().props.value).toBe('');
    expect(unsaved).toHaveBeenLastCalledWith(false);
  });

  it('ConnectSheet never shows the key again, also when connected', async () => {
    await open(notionServices().services);
    await enterKey();
    await press(`connect-database-${BACKLOG.id}`);

    expect(screen.queryByTestId('connect-key')).toBeNull();
    expect(JSON.stringify(screen.toJSON())).not.toContain('test-key');
  });
});

describe('ConnectSheet when something is wrong', () => {
  it.each([
    ['a refused key', new NoAccessError('/v1/search'), connectText.wrongKey],
    ['no internet', new NotionOfflineError('search'), connectText.offline],
    ['a busy Notion', new NotionBusyError('search', 1000), connectText.busy],
    ['anything else', new Error('secret detail'), connectText.failed],
  ])('ConnectSheet says %s in plain words and takes the key again', async (_, error, words) => {
    const { services, connect } = notionServices();
    connect.mockRejectedValueOnce(error);
    const announce = spyAnnounce();
    await open(services);

    await enterKey();
    expect(screen.getByRole('alert')).toHaveTextContent(words);
    expect(announce.mock.calls.filter(([said]) => said === words)).toHaveLength(1);
    await enterKey();

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(connectText.pickDatabase)).toBeTruthy();
  });
});

describe('ConnectSheet with the databases it finds', () => {
  it('ConnectSheet says that no database was found', async () => {
    const { services, connect } = notionServices();
    connect.mockResolvedValue([]);
    await open(services);

    await enterKey();

    expect(screen.getByRole('alert')).toHaveTextContent(connectText.noDatabases);
    expect(keyField()).toBeTruthy();
  });

  it('ConnectSheet tells databases of one name apart and says what to do', async () => {
    const { services, connect } = notionServices();
    connect.mockResolvedValue([BACKLOG, { ...OTHER, name: 'Backlog' }]);
    await open(services);

    await enterKey();

    expect(screen.getByText('Backlog (1 of 2)')).toBeTruthy();
    expect(screen.getByText('Backlog (2 of 2)')).toBeTruthy();
    expect(screen.getByText(/More than one database is called “Backlog”/)).toBeTruthy();
  });
});

describe('ConnectSheet when choosing fails', () => {
  it.each([
    ['a missing column', new MissingColumnError('Day'), connectText.missingColumn('Day')],
    ['no access', new NoAccessError('/v1/data_sources'), connectText.noAccess],
    ['unsent changes', new UnsentChangesError(2, false), changeDatabaseText.unsent(2)],
  ])('ConnectSheet keeps the list after %s, to try again', async (_, error, words) => {
    const { services, choose } = notionServices();
    choose.mockRejectedValueOnce(error);
    await open(services);
    await enterKey();

    await press(`connect-database-${BACKLOG.id}`);
    expect(screen.getByRole('alert')).toHaveTextContent(words);
    await press(`connect-database-${BACKLOG.id}`);

    expect(screen.getByText('Connected, 16 tasks')).toBeTruthy();
  });
});

describe('ConnectSheet after the connection', () => {
  it('ConnectSheet goes back from the list to another key', async () => {
    await open(notionServices().services);
    await enterKey();

    await press('connect-other-key');

    expect(keyField()).toBeTruthy();
  });

  it('ConnectSheet shows a first sync that failed beside the connection', async () => {
    const { services, choose } = notionServices();
    choose.mockImplementation(async () => {
      services.store.settings.sync = { kind: 'read_failed' };
      return { count: 16 };
    });
    await open(services);
    await enterKey();

    await press(`connect-database-${BACKLOG.id}`);

    expect(screen.getByText(syncText.readFailed)).toBeTruthy();
  });
});

describe('ConnectSheet while it waits', () => {
  it('ConnectSheet connects once for a double tap', async () => {
    const { services, connect } = notionServices();
    connect.mockImplementation(() => deferred<never[]>().promise);
    await open(services);
    await fireEvent.changeText(keyField(), 'test-key');

    await fireEvent.press(screen.getByTestId('connect-submit'));
    await fireEvent(keyField(), 'submitEditing');
    await fireEvent.press(screen.getByTestId('connect-submit'));

    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('ConnectSheet starts no second connect from the enter key', async () => {
    const { services, connect } = notionServices();
    connect.mockImplementation(() => deferred<never[]>().promise);
    await open(services);
    await enterKey();

    await fireEvent.changeText(keyField(), 'test-key');
    await fireEvent(keyField(), 'submitEditing');

    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('ConnectSheet chooses once, holds every button and says Connecting', async () => {
    const { services, choose } = notionServices();
    choose.mockImplementation(() => deferred<{ count: number }>().promise);
    await open(services);
    await enterKey();

    await press(`connect-database-${BACKLOG.id}`);
    await press(`connect-database-${OTHER.id}`);

    expect(choose).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId(`connect-database-${OTHER.id}`)).toBeDisabled();
    expect(screen.getByText(connectText.connecting)).toBeTruthy();
  });
});

describe('ConnectSheet with a tap or answer too late', () => {
  it('ConnectSheet does not let the second tap of a double tap choose a database', async () => {
    const { services, choose } = notionServices();
    await open(services);
    await fireEvent.changeText(keyField(), 'test-key');
    await fireEvent.press(screen.getByTestId('connect-submit'));
    await wait(100);

    await fireEvent.press(screen.getByTestId(`connect-database-${BACKLOG.id}`));

    expect(choose).not.toHaveBeenCalled();
  });

  it('ConnectSheet does nothing with an answer that comes after it is closed', async () => {
    const { services, connect, choose } = connectedServices();
    const answer = deferred<(typeof BACKLOG)[]>();
    connect.mockImplementation(() => answer.promise);
    const announce = spyAnnounce();
    const { unmount, toast } = await open(services);
    await press('connect-change-key');
    await enterKey();
    announce.mockClear();

    await unmount();
    await act(async () => answer.resolve([BACKLOG]));

    expect(choose).not.toHaveBeenCalled();
    expect(announce).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });
});
