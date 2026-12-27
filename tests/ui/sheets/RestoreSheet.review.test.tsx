/** What the review of T-79 asked for. */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import type { RestorePlan } from '../../../src/domain/backup/restorePlan';
import { StoreBusyError } from '../../../src/domain/errors';
import { saveFailedText } from '../../../src/domain/text';
import { restoreText } from '../../../src/domain/textBackup';
import { RestoreSession } from '../../../src/ui/sheets/restore/session';
import { wait } from '../components/support';
import { deferred, FILE, open, pickedFileServices, planOf, press, settle } from './restoreSetup';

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

const tell = () => undefined;

/** A session that asks, with a restore that does not answer. */
async function asking() {
  const services = pickedFileServices(2);
  services.backup.restore = jest.fn(() => new Promise<never>(() => undefined));
  const session = new RestoreSession(services.backup);
  await session.choose();
  return { services, session };
}

describe('RestoreSession with a restore under way', () => {
  it('RestoreSession restores once when Restore is confirmed twice', async () => {
    const { services, session } = await asking();

    void session.confirm(tell);
    void session.confirm(tell);

    expect(services.backup.restore).toHaveBeenCalledTimes(1);
  });

  it('RestoreSession takes no other file while a restore runs', async () => {
    const { services, session } = await asking();
    services.backup.chooseFile = jest.fn(async () => null);
    void session.confirm(tell);

    await session.choose();

    expect(services.backup.chooseFile).not.toHaveBeenCalled();
    expect(session.get().k).toBe('restoring');
  });
});

describe('RestoreSession with an old read', () => {
  it('RestoreSession keeps the newer file when an abandoned read answers late', async () => {
    const services = pickedFileServices(2);
    const old = deferred<RestorePlan>();
    services.backup.plan = jest
      .fn<typeof services.backup.plan>()
      .mockReturnValueOnce(old.promise)
      .mockResolvedValue(planOf(1));
    const session = new RestoreSession(services.backup);
    void session.choose();
    await wait(0);
    await session.choose();

    old.resolve(planOf(0));
    await wait(0);

    const state = session.get();
    expect(state.k === 'ask' && state.plan.remove.length).toBe(1);
    expect(services.backup.restore).not.toHaveBeenCalled();
  });
});

describe('RestoreSheet with nothing to remove at first', () => {
  it('RestoreSheet shows the list and asks again when it comes back changed', async () => {
    const services = pickedFileServices(0);
    services.backup.restore = jest.fn(async () => ({ kind: 'changed' as const, plan: planOf(2) }));
    await open(services);

    await press('restore-choose');
    await settle();
    expect(services.backup.restore).not.toHaveBeenCalled();
    await press('restore-confirm');
    await settle();

    expect(screen.getByText(restoreText.listChanged)).toBeTruthy();
    expect(screen.getByText('Task 2')).toBeTruthy();
    expect(screen.getByTestId('restore-confirm')).toBeEnabled();
    expect(services.backup.restore).toHaveBeenCalledTimes(1);
  });
});

describe('RestoreSheet when the file cannot be compared', () => {
  it.each([new StoreBusyError(), new Error('secret detail')])(
    'RestoreSheet does not say a save failed when the file cannot be compared (%s)',
    async (error) => {
      const services = pickedFileServices();
      services.backup.plan = () => Promise.reject(error);
      await open(services);

      await press('restore-choose');

      expect(screen.queryByText(saveFailedText)).toBeNull();
      expect(screen.getByText(restoreText.openFailed)).toBeTruthy();
    },
  );
});

describe('RestoreSheet messages after its work', () => {
  it('RestoreSheet names Restore when the list changes with the sheet closed', async () => {
    const services = pickedFileServices(2);
    const run = deferred<{ kind: 'changed'; plan: RestorePlan }>();
    services.backup.restore = () => run.promise;
    const { toast, unmount } = await open(services);
    await press('restore-choose');
    await settle();
    await press('restore-confirm').catch(() => undefined);
    await unmount();

    run.resolve({ kind: 'changed', plan: planOf(3) });
    await wait(0);

    expect(toast).toHaveBeenCalledWith(`Restore: ${restoreText.listChanged}`);
    await open(services);
    expect(screen.getByText(restoreText.listChanged)).toBeTruthy();
    expect(screen.getByText('Task 3')).toBeTruthy();
  });

  it('RestoreSheet drops "No tasks will be removed." once restored', async () => {
    const services = pickedFileServices(0);
    await open(services);

    await press('restore-choose');
    await settle();
    expect(screen.getByText(restoreText.willRemove(0))).toBeTruthy();
    await press('restore-confirm');

    expect(screen.getByText(restoreText.done)).toBeTruthy();
    expect(screen.queryByText(restoreText.willRemove(0))).toBeNull();
  });
});

/** The words of each element the screen reader was sent to. */
const spyFocus = () => {
  const spy = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
  // The preset's own stand-in keeps what earlier tests sent.
  spy.mockClear();
  const words = () =>
    spy.mock.calls.map(
      ([to]) => (to as unknown as { props: { children?: unknown } }).props.children,
    );
  return { spy, words };
};
const SUMMARY = '24 Dec 2026, 16 tasks';

describe('RestoreSheet screen reader focus', () => {
  it('RestoreSheet goes to the date and count with the list, and again with the result', async () => {
    const services = pickedFileServices(2);
    await open(services);
    const { spy, words } = spyFocus();

    await press('restore-choose');
    expect(words()).toEqual([SUMMARY]);
    await settle();
    spy.mockClear();
    await press('restore-confirm');

    expect(words()).toEqual([SUMMARY]);
  });

  it('RestoreSheet goes back to the top of a changed list, and not for a failure', async () => {
    const services = pickedFileServices(2);
    services.backup.restore = jest
      .fn<typeof services.backup.restore>()
      .mockRejectedValueOnce(new StoreBusyError())
      .mockResolvedValue({ kind: 'changed', plan: { ...planOf(3), storeSeq: FILE.createdAt } });
    await open(services);
    await press('restore-choose');
    await settle();
    const { spy, words } = spyFocus();

    await press('restore-confirm');
    expect(words()).toEqual([]);
    await settle();
    spy.mockClear();
    await press('restore-confirm');

    expect(words()).toEqual([SUMMARY]);
  });
});
