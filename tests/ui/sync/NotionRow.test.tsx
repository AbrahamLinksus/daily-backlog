import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { clockOf } from '../../../src/domain/dates';
import type { SyncState } from '../../../src/domain/settings';
import { syncText } from '../../../src/domain/textSync';
import { styleOf, wait } from '../components/support';
import { becomes, connected, held, openSettings, press } from './setup';

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<typeof import('../reanimatedMock')>('../reanimatedMock').reanimated,
);

const MINUTE = 60_000;
const DANGER = '#FF6B6B';

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

const colourOf = (text: string) =>
  Object.assign({}, ...[screen.getByText(text).props.style].flat(3).filter(Boolean)).color;

describe('the Notion row, not connected', () => {
  it('says so and offers Connect Notion, without Sync now', async () => {
    await openSettings(connected({ kind: 'not_connected' }));

    expect(screen.getByText('Not connected. Your tasks are saved on this phone.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Connect Notion' })).toBeTruthy();
    expect(screen.queryByText('Sync now')).toBeNull();
  });

  it('opens the Connect sheet over Settings', async () => {
    const { replace } = await openSettings(connected({ kind: 'not_connected' }));

    await press('settings-connect');

    expect(replace).toHaveBeenCalledWith({ k: 'connect' });
  });
});

describe('the Notion row, connected', () => {
  it('says how long ago the last sync was, and follows the minutes', async () => {
    const services = connected({ kind: 'ok', at: 0 });
    services.clock.value = { ...services.clock.value, ms: 4 * MINUTE };

    await openSettings(services);

    expect(screen.getByText('Synced 4 minutes ago')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sync now, Notion' })).toBeTruthy();
    services.clock.value = { ...services.clock.value, ms: 5 * MINUTE, time: clockOf(14, 11) };
    await wait(MINUTE);
    expect(screen.getByText('Synced 5 minutes ago')).toBeTruthy();
  });
});

describe('the Notion row and the way to the sheet', () => {
  it('offers Change connection beside Sync now', async () => {
    const { replace } = await openSettings(connected());

    await press('settings-connect');

    expect(screen.getByRole('button', { name: 'Change connection' })).toBeTruthy();
    expect(screen.queryByText('Connect Notion')).toBeNull();
    expect(replace).toHaveBeenCalledWith({ k: 'connect' });
  });

  it.each<[SyncState, string, boolean]>([
    [{ kind: 'offline', since: 0 }, 'Offline. 3 changes waiting.', false],
    [{ kind: 'read_failed' }, syncText.readFailed, false],
    [{ kind: 'no_access' }, syncText.noAccess, true],
    [{ kind: 'missing_column', name: 'Day' }, syncText.missingColumn('Day'), true],
    // The tests' zone is one hour ahead of UTC in December.
    [{ kind: 'busy', until: Date.UTC(2026, 11, 24, 13, 30) }, syncText.busy('2:30 PM'), false],
  ])('says what %o means', async (state, words, bad) => {
    const services = connected(state);
    services.unsent = { waiting: 3, failed: 0, asked: null };

    await openSettings(services);

    expect(screen.getByText(words)).toBeTruthy();
    expect(colourOf(words) === DANGER).toBe(bad);
  });
});

describe('the Notion row and changes not sent', () => {
  it('says how many changes wait after a sync', async () => {
    const services = connected();
    services.unsent = { waiting: 2, failed: 0, asked: null };

    await openSettings(services);

    expect(screen.getByText(syncText.waiting(2))).toBeTruthy();
  });

  it('says in red how many changes could not be sent', async () => {
    const services = connected();
    services.unsent = { waiting: 2, failed: 1, asked: null };

    await openSettings(services);

    expect(screen.getByText("1 change couldn't be sent. Tap Sync now to try again.")).toBeTruthy();
    expect(colourOf(syncText.notSent(1))).toBe(DANGER);
    expect(screen.queryByText(syncText.waiting(2))).toBeNull();
  });
});

describe('changes waiting while nothing is sent', () => {
  it.each<SyncState>([
    { kind: 'no_access' },
    { kind: 'missing_column', name: 'Day' },
    { kind: 'ask_empty', count: 16 },
  ])('are said in %o', async (state) => {
    const services = connected(state);
    services.unsent = { waiting: 2, failed: 0, asked: null };

    await openSettings(services);

    expect(screen.getByText(syncText.waiting(2))).toBeTruthy();
  });
});

describe('the Notion row as it changes', () => {
  it('follows the state as it changes', async () => {
    const services = connected();
    await openSettings(services);

    await becomes(services, { kind: 'no_access' });

    expect(screen.getByText(syncText.noAccess)).toBeTruthy();
  });

  it('has a time read aloud only for what is not merely up to date', async () => {
    const services = connected();
    await openSettings(services);
    const live = (text: string) => screen.getByText(text).props.accessibilityLiveRegion;

    expect(live('Synced just now')).toBe('none');
    await becomes(services, { kind: 'no_access' });

    expect(live(syncText.noAccess)).toBe('polite');
  });

  it('gives Connect Notion a touch area of 48', async () => {
    await openSettings(connected());

    expect(styleOf('settings-connect').minHeight).toBeGreaterThanOrEqual(48);
  });
});

describe('the Notion row while the state is read', () => {
  it('shows only the name until the state is known', async () => {
    const services = connected();
    services.store.setting = () => new Promise(() => {});

    await openSettings(services);

    expect(screen.getByText('Notion')).toBeTruthy();
    expect(screen.queryByTestId('settings-sync')).toBeNull();
    expect(screen.queryByTestId('settings-connect')).toBeNull();
  });

  it('says Offline without a number while the changes cannot be read, and reads again', async () => {
    const services = connected({ kind: 'offline', since: 0 });
    const pending = jest.fn(services.sync.pending);
    // The row and the question each read it once.
    pending.mockRejectedValueOnce(new Error('secret detail'));
    pending.mockRejectedValueOnce(new Error('secret detail'));
    services.sync.pending = pending;

    await openSettings(services);
    expect(screen.getByText('Offline.')).toBeTruthy();
    expect(screen.queryByText(/secret/)).toBeNull();
    await wait(1000);

    expect(screen.getByText(syncText.offline(0))).toBeTruthy();
  });
});

describe('Sync now', () => {
  const tap = () => fireEvent.press(screen.getByTestId('settings-sync'));

  it('asks once for a double tap, and says Syncing until it answers', async () => {
    const services = connected();
    const sync = held<SyncState>({ kind: 'ok', at: 0 });
    services.sync.syncNow = sync.call;
    await openSettings(services);

    await tap();
    await tap();
    await wait(500);

    expect(sync.call.mock.calls).toEqual([['manual']]);
    expect(screen.getByText('Syncing')).toBeTruthy();
    expect(screen.getByTestId('settings-sync')).toBeDisabled();
    sync.release();
    await wait(0);
    expect(screen.queryByText('Syncing')).toBeNull();
    expect(screen.getByTestId('settings-sync')).toBeEnabled();
  });

  it('still says Syncing when Settings is opened again meanwhile', async () => {
    const services = connected();
    const sync = held<SyncState>({ kind: 'ok', at: 0 });
    services.sync.syncNow = sync.call;
    await openSettings(services);
    await tap();
    await screen.unmount();

    await openSettings(services);

    expect(screen.getByText('Syncing')).toBeTruthy();
    expect(screen.getByTestId('settings-sync')).toBeDisabled();
    sync.release();
    await wait(0);
  });
});

describe('what Sync now says afterwards', () => {
  it('says Synced with Notion when this sync worked', async () => {
    const services = connected();
    services.sync.syncNow = async () => ({ kind: 'ok', at: services.clock.now().ms });
    const { toast } = await openSettings(services);

    await press('settings-sync');

    expect(toast.mock.calls).toEqual([['Synced with Notion']]);
  });

  it('leaves a state of its own to the row, without a toast', async () => {
    const services = connected();
    services.sync.syncNow = async () => ({ kind: 'offline', since: 0 });
    const { toast } = await openSettings(services);

    await press('settings-sync');

    expect(toast).not.toHaveBeenCalled();
  });

  it('says that it did not work when it could not start and left an older state', async () => {
    const services = connected();
    services.sync.syncNow = async () => ({ kind: 'ok', at: -MINUTE });
    const { toast } = await openSettings(services);

    await press('settings-sync');

    expect(toast.mock.calls).toEqual([["That didn't work. Try again."]]);
  });
});

describe('no success while changes are left', () => {
  it.each([
    ['a change was refused', { waiting: 0, failed: 1, asked: null }],
    ['changes still wait', { waiting: 2, failed: 0, asked: null }],
  ])('claims no success when %s', async (_why, unsent) => {
    const services = connected();
    services.sync.syncNow = async () => ({ kind: 'ok', at: services.clock.now().ms });
    services.unsent = unsent;
    const { toast } = await openSettings(services);

    await press('settings-sync');

    expect(toast).not.toHaveBeenCalled();
  });

  it('claims no success when the changes cannot be counted', async () => {
    const services = connected();
    services.sync.syncNow = async () => ({ kind: 'ok', at: services.clock.now().ms });
    services.sync.pending = () => Promise.reject(new Error('secret detail'));
    const { toast } = await openSettings(services);

    await press('settings-sync');

    expect(toast).not.toHaveBeenCalled();
  });

  it('says that it did not work when it throws', async () => {
    const services = connected();
    services.sync.syncNow = () => Promise.reject(new Error('secret detail'));
    const { toast } = await openSettings(services);

    await press('settings-sync');

    expect(toast.mock.calls).toEqual([["That didn't work. Try again."]]);
    expect(screen.getByTestId('settings-sync')).toBeEnabled();
  });
});
