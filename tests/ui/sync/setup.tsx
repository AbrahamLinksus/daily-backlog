/** What the tests of the sync rows and the question share. Each file does its own `jest.mock`. */
import { jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import type { SyncState } from '../../../src/domain/settings';
import { SettingsSheet } from '../../../src/ui/sheets/SettingsSheet';
import { wait } from '../components/support';
import type { FakeServices } from '../fakes/fakeServices';
import { draw, packServices } from '../sheets/charactersSetup';

export function connected(state: SyncState = { kind: 'ok', at: 0 }): FakeServices {
  const services = packServices();
  services.store.settings.sync = state;
  return services;
}

export async function openSettings(services: FakeServices) {
  const drawn = await draw(<SettingsSheet />, services);
  await wait(500);
  return drawn;
}

/** As after a sync: the state is saved and the store tells its listeners. */
export async function becomes(services: FakeServices, state: SyncState) {
  services.store.settings.sync = state;
  services.store.change([]);
  await wait(0);
}

export const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await wait(500);
};

/** A call that answers only when told to. */
export function held<T>(value: T) {
  let release = () => {};
  const call = jest.fn(
    () =>
      new Promise<T>((resolve) => {
        release = () => resolve(value);
      }),
  );
  return { call, release: () => release() };
}
