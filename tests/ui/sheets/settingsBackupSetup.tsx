/** What the tests of the backup row share. Each file does its own `jest.mock`. */
import { jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { dayOf } from '../../../src/domain/dates';
import { SettingsSheet } from '../../../src/ui/sheets/SettingsSheet';
import { wait } from '../components/support';
import type { FakeServices } from '../fakes/fakeServices';
import { draw, packServices } from './charactersSetup';

export const PHONE =
  'content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FBacklog';

export async function openSettings(services: FakeServices) {
  const drawn = await draw(<SettingsSheet />, services);
  await wait(500);
  return drawn;
}

export const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await wait(0);
};

/** `chooseFolder` saves the folder, and `runDaily` records how the day's file went. */
export function pickingServices(ok = true): FakeServices {
  const services = packServices();
  services.backup.chooseFolder = jest.fn(async () => {
    services.store.settings.backupFolderUri = PHONE;
    services.store.settings.lastBackup = null;
    services.store.change([]);
  });
  services.backup.runDaily = jest.fn(async () => {
    services.store.settings.lastBackup = { day: dayOf(2026, 12, 24), ok };
    services.store.change([]);
  });
  return services;
}
