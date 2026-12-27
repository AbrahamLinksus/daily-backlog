import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { screen } from '@testing-library/react-native';

import { dayOf } from '../../../src/domain/dates';
import { FolderNotSupportedError } from '../../../src/domain/errors';
import { saveFailedText } from '../../../src/domain/text';
import { backupText } from '../../../src/domain/textBackup';
import { folderName } from '../../../src/ui/sheets/settings/folderName';
import { colors } from '../../../src/ui/theme/tokens';
import { packServices } from './charactersSetup';
import { openSettings, PHONE, pickingServices, press } from './settingsBackupSetup';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('SettingsSheet backup row', () => {
  it('SettingsSheet with no folder offers to choose one', async () => {
    await openSettings(packServices());

    expect(screen.getByText(backupText.noFolder)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose folder, Backup' })).toBeTruthy();
    expect(screen.queryByText(backupText.notYet)).toBeNull();
  });

  it('SettingsSheet shows the folder and the last backup', async () => {
    const services = packServices();
    services.store.settings.backupFolderUri = PHONE;
    services.store.settings.lastBackup = { day: dayOf(2026, 12, 24), ok: true };

    await openSettings(services);

    expect(screen.getByText('Saving to Backlog')).toBeTruthy();
    expect(screen.getByText('Last backup on 24 Dec')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Change folder, Backup' })).toBeTruthy();
  });

  it('SettingsSheet shows a failed backup in the danger colour', async () => {
    const services = packServices();
    services.store.settings.backupFolderUri = PHONE;
    services.store.settings.lastBackup = { day: dayOf(2026, 12, 24), ok: false };

    await openSettings(services);

    expect(screen.getByText('Last backup failed on 24 Dec')).toHaveStyle({ color: colors.danger });
  });
});

describe('SettingsSheet choosing a folder', () => {
  it('SettingsSheet runs the backup after a folder is chosen and shows the result', async () => {
    const services = pickingServices();
    const { toast } = await openSettings(services);

    await press('settings-folder');

    expect(services.backup.runDaily).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Last backup on 24 Dec')).toBeTruthy();
    expect(toast).not.toHaveBeenCalled();
  });

  it.each([
    ['a refused folder', new FolderNotSupportedError(), backupText.cannotSaveThere],
    ['another failure', new Error('secret detail'), saveFailedText],
  ])('SettingsSheet keeps the old folder after %s', async (_name, error, words) => {
    const services = packServices();
    services.store.settings.backupFolderUri = PHONE;
    services.backup.chooseFolder = () => Promise.reject(error);
    services.backup.runDaily = jest.fn(async () => undefined);
    const { toast } = await openSettings(services);

    await press('settings-folder');

    expect(toast).toHaveBeenCalledWith(words);
    expect(services.backup.runDaily).not.toHaveBeenCalled();
    expect(screen.getByText('Saving to Backlog')).toBeTruthy();
  });
});

describe('SettingsSheet restore row', () => {
  it('SettingsSheet opens Restore over itself', async () => {
    const { replace } = await openSettings(packServices());

    await press('settings-restore');

    // `draw` hands `open` and `replace` the same spy.
    expect(replace).toHaveBeenCalledWith({ k: 'restore' });
  });
});

describe('folderName', () => {
  const tree = (authority: string, id: string) =>
    `content://${authority}/tree/${encodeURIComponent(id)}`;
  const PHONE_AT = 'com.android.externalstorage.documents';
  const DOWNLOADS = 'com.android.providers.downloads.documents';

  it.each([
    ['a phone folder', tree(PHONE_AT, 'primary:Documents/Backlog'), 'Backlog'],
    ['a card folder with a slash at the end', `${tree(PHONE_AT, '1A2B-3C4D:Copies')}/`, 'Copies'],
    ['the whole card', tree(PHONE_AT, '1A2B-3C4D:'), null],
    ['Downloads', tree(DOWNLOADS, 'downloads'), 'Downloads'],
    ['a path in Downloads', tree(DOWNLOADS, 'raw:/storage/emulated/0/Download/Keep'), 'Keep'],
    ['a numbered Downloads folder', tree(DOWNLOADS, 'msd:1000000123'), null],
    ['a cloud folder', tree('com.google.android.apps.docs.storage', 'acc=1;doc=abc'), null],
    ['a broken address', 'content://x/tree/%E0%A4%A', null],
  ])('folderName of %s', (_name, uri, name) => {
    expect(folderName(uri)).toBe(name);
  });
});
