/** What the Connect Notion sheet's tests share. Each file does its own `jest.mock`. */
import { jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { NavContext, type Nav } from '../../../src/ui/nav/NavContext';
import { ToastContext } from '../../../src/ui/nav/ToastContext';
import { ContainerContext, type Services } from '../../../src/ui/services';
import { ConnectSheet } from '../../../src/ui/sheets/ConnectSheet';
import { SheetUnsaved } from '../../../src/ui/sheets/SheetContext';
import { wait } from '../components/support';
import { FakeServices, task } from '../fakes/fakeServices';

export { deferred } from './restoreSetup';

export const BACKLOG = { id: '00000000-0000-4000-8000-000000000101', name: 'Backlog' };
export const OTHER = { id: '00000000-0000-4000-8000-000000000102', name: 'Chores' };

type Sync = Services['sync'];

/** Not connected. A key finds `Backlog` and `Chores`; choosing one connects 16 tasks. */
export function notionServices() {
  const services = new FakeServices();
  services.store.tasks = Array.from({ length: 16 }, (_, i) => task(i + 1));
  const { settings } = services.store;
  const connect = jest.fn<Sync['connect']>(async () => [BACKLOG, OTHER]);
  const choose = jest.fn<Sync['choose']>(async (database) => {
    settings.dataSourceId = database.id;
    settings.databaseName = database.name;
    settings.sync = { kind: 'ok', at: 0 };
    services.store.change(services.store.tasks);
    return { count: services.store.tasks.length };
  });
  const disconnect = jest.fn<Sync['disconnect']>(async () => {
    settings.sync = { kind: 'not_connected' };
    services.store.change(services.store.tasks);
  });
  services.sync = { ...services.sync, connect, choose, disconnect };
  return { services, connect, choose, disconnect };
}

/** The same, already connected to `Backlog`. */
export function connectedServices() {
  const fake = notionServices();
  Object.assign(fake.services.store.settings, {
    dataSourceId: BACKLOG.id,
    databaseName: BACKLOG.name,
    sync: { kind: 'ok', at: 0 },
  });
  return fake;
}

export const spyAnnounce = () => jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

export async function open(services: FakeServices) {
  const toast = jest.fn<(message: string) => void>();
  const unsaved = jest.fn<(value: boolean) => void>();
  const nav: Nav = {
    tab: 'today',
    sheets: [],
    go: jest.fn(),
    open: jest.fn(),
    replace: jest.fn(),
    close: jest.fn(),
  };
  const { unmount } = await render(
    <ContainerContext.Provider value={services}>
      <ToastContext.Provider value={toast}>
        <NavContext.Provider value={nav}>
          <SheetUnsaved.Provider value={unsaved}>
            <ConnectSheet />
          </SheetUnsaved.Provider>
        </NavContext.Provider>
      </ToastContext.Provider>
    </ContainerContext.Provider>,
  );
  await wait(500);
  return { toast, unsaved, unmount };
}

/** A tap, then past the double tap, so that the next button takes its own tap. */
export const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await wait(500);
};

export const keyField = () => screen.getByTestId('connect-key');

export const enterKey = async (key = 'test-key') => {
  await fireEvent.changeText(keyField(), key);
  await press('connect-submit');
};
