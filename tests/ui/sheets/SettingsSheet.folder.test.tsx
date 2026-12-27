/** Choosing a backup folder: the wait for it, and what happens when no answer comes. */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { FolderNotSupportedError } from '../../../src/domain/errors';
import { backupText } from '../../../src/domain/textBackup';
import { packText } from '../../../src/domain/textPacks';
import { wait } from '../components/support';
import type { FakeServices } from '../fakes/fakeServices';
import { deferred } from './restoreSetup';
import { openSettings, pickingServices, press } from './settingsBackupSetup';
import { packServices } from './charactersSetup';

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

const button = () => screen.getByTestId('settings-folder');

/** A phone whose folder choice the test ends by hand. */
function waiting() {
  const services: FakeServices = packServices();
  const check = deferred<void>();
  services.backup.chooseFolder = jest.fn(() => check.promise);
  return { services, check };
}

describe('SettingsSheet while the folder choice is out', () => {
  it('SettingsSheet holds the button and claims no check before a folder is picked', async () => {
    const { services } = waiting();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await openSettings(services);

    await press('settings-folder');

    expect(button()).toBeDisabled();
    expect(screen.queryByText(/checking/i)).toBeNull();
    expect(screen.queryByText(packText.slow)).toBeNull();
    expect(announce).not.toHaveBeenCalled();
  });

  it('SettingsSheet says once that it has not finished, and shows a late refusal', async () => {
    const { services, check } = waiting();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const { toast } = await openSettings(services);
    await press('settings-folder');

    await wait(29_000);

    expect(screen.getByText(packText.slow).props.accessibilityLiveRegion).toBe('none');
    expect(announce.mock.calls).toEqual([[packText.slow]]);
    expect(button()).toBeDisabled();
    check.reject(new FolderNotSupportedError());
    await wait(0);
    expect(toast).toHaveBeenCalledWith(backupText.cannotSaveThere);
    expect(screen.queryByText(packText.slow)).toBeNull();
    expect(button()).toBeEnabled();
  });
});

describe('SettingsSheet opened again during the folder choice', () => {
  it('SettingsSheet opened again still holds the button', async () => {
    const { services, check } = waiting();
    const first = await openSettings(services);
    await press('settings-folder');
    await screen.unmount();

    await openSettings(services);
    expect(button()).toBeDisabled();
    check.reject(new FolderNotSupportedError());
    await wait(0);

    expect(first.toast).toHaveBeenCalledWith(backupText.cannotSaveThere);
    expect(button()).toBeEnabled();
    expect(services.backup.chooseFolder).toHaveBeenCalledTimes(1);
  });
});

describe('SettingsSheet when no answer to the folder choice comes', () => {
  it('SettingsSheet lets the button go after 35 seconds', async () => {
    const { services } = waiting();
    await openSettings(services);
    await press('settings-folder');

    await wait(35_000);
    await wait(500);

    expect(button()).toBeEnabled();
    expect(screen.queryByText(packText.slow)).toBeNull();
  });

  it('SettingsSheet ignores what an old choice says once a newer one is out', async () => {
    const old = deferred<void>();
    const newer = deferred<void>();
    const services = packServices();
    services.backup.chooseFolder = jest
      .fn<() => Promise<void>>()
      .mockReturnValueOnce(old.promise)
      .mockReturnValue(newer.promise);
    const { toast } = await openSettings(services);
    await press('settings-folder');
    await wait(35_000);
    await wait(500);
    await press('settings-folder');

    old.reject(new FolderNotSupportedError());
    await wait(0);

    expect(toast).not.toHaveBeenCalled();
    expect(button()).toBeDisabled();
  });
});

describe('SettingsSheet after the folder is chosen', () => {
  it('SettingsSheet lets the button go once the folder is checked, not after the backup', async () => {
    const services = pickingServices();
    services.backup.runDaily = () => new Promise(() => undefined);
    await openSettings(services);

    await press('settings-folder');
    await wait(500);

    expect(button()).toBeEnabled();
    expect(screen.getByText(backupText.notYet)).toBeTruthy();
  });

  it('SettingsSheet says nothing when no folder was picked', async () => {
    const { toast } = await openSettings(packServices());

    await press('settings-folder');

    expect(toast).not.toHaveBeenCalled();
    expect(screen.getByText(backupText.noFolder)).toBeTruthy();
    expect(screen.queryByText(packText.slow)).toBeNull();
  });
});
