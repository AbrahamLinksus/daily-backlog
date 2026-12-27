import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { screen } from '@testing-library/react-native';

import { SafetyCopyError } from '../../../src/domain/errors';

import { restoreText } from '../../../src/domain/textBackup';
import { packText } from '../../../src/domain/textPacks';
import { wait } from '../components/support';
import { pickedFileServices, press, settle, open, planOf, deferred } from './restoreSetup';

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

const restoreButton = () => screen.getByTestId('restore-confirm');

/** A sheet with a restore that the test ends by hand. */
const running = async (count = 2) => {
  const services = pickedFileServices(count);
  const restore = deferred<{ kind: 'done' }>();
  services.backup.restore = jest.fn(() => restore.promise);
  const drawn = await open(services);
  await press('restore-choose');
  await settle();
  await press('restore-confirm').catch(() => undefined);
  return { services, restore, ...drawn };
};

describe('RestoreSheet while it runs', () => {
  it('RestoreSheet says it is restoring, holds the buttons and cannot be left', async () => {
    const { saving } = await running();

    expect(screen.getByText('Restoring')).toBeTruthy();
    expect(restoreButton()).toBeDisabled();
    expect(screen.getByTestId('restore-cancel')).toBeDisabled();
    expect(saving).toHaveBeenLastCalledWith(true);
  });

  it('RestoreSheet lets go after the limit and says it is slow', async () => {
    const { saving } = await running();

    await wait(10_000);

    expect(screen.getByText(packText.slow)).toBeTruthy();
    expect(saving).toHaveBeenLastCalledWith(false);
    expect(restoreButton()).toBeDisabled();
  });
});

describe('RestoreSheet left and opened again', () => {
  it('RestoreSheet opened again still shows it restoring, and then the result', async () => {
    const { services, restore, unmount, toast } = await running();
    await unmount();

    await open(services);
    expect(screen.getByText('Restoring')).toBeTruthy();
    expect(screen.queryByTestId('restore-choose')).toBeNull();
    await wait(0);
    restore.resolve({ kind: 'done' });
    await wait(0);

    expect(screen.getByText(restoreText.done)).toBeTruthy();
    expect(services.backup.restore).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('RestoreSheet closed before the end', () => {
  it.each([
    ['done', restoreText.done],
    ['failed', restoreText.safetyCopyFailed],
  ])('RestoreSheet closed while running says it %s in a message', async (how, words) => {
    const { services, restore, unmount, toast } = await running();
    await unmount();

    if (how === 'done') restore.resolve({ kind: 'done' });
    else restore.reject(new SafetyCopyError());
    await wait(0);

    expect(toast).toHaveBeenCalledWith(words);
    await open(services);
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeTruthy();
  });

  it('RestoreSheet closed while the file is read restores nothing', async () => {
    const services = pickedFileServices(0);
    const plan = deferred<ReturnType<typeof planOf>>();
    services.backup.plan = () => plan.promise;
    const { unmount } = await open(services);
    await press('restore-choose');
    await unmount();

    plan.resolve(planOf(0));
    await wait(0);

    expect(services.backup.restore).not.toHaveBeenCalled();
    await open(services);
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeTruthy();
    expect(screen.queryByTestId('restore-confirm')).toBeNull();
  });
});
