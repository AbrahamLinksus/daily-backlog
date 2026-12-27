/** What the Restore sheet's tests share. Each file does its own `jest.mock`. */
import { jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { BackupFile } from '../../../src/domain/backup/format';
import type { RestorePlan } from '../../../src/domain/backup/restorePlan';
import { dayOf } from '../../../src/domain/dates';
import { NavContext, type Nav } from '../../../src/ui/nav/NavContext';
import { ToastContext } from '../../../src/ui/nav/ToastContext';
import { ContainerContext } from '../../../src/ui/services';
import { RestoreSheet } from '../../../src/ui/sheets/RestoreSheet';
import { SheetSaving } from '../../../src/ui/sheets/SheetContext';
import { wait } from '../components/support';
import { FakeServices, task } from '../fakes/fakeServices';

export const FILE: BackupFile = {
  app: 'daily-backlog',
  format: 1,
  createdAt: 0,
  day: dayOf(2026, 12, 24),
  doneSince: dayOf(2026, 11, 24),
  tasks: [],
  settings: {
    morning: '08:00' as BackupFile['settings']['morning'],
    evening: '21:00' as BackupFile['settings']['evening'],
    remindersOn: true,
    hideNamesOnWidget: false,
    characterSoundsOn: true,
  },
};

export const planOf = (removed: number): RestorePlan => ({
  update: [],
  create: [],
  remove: Array.from({ length: removed }, (_, i) => task(i + 1)),
  storeSeq: 1,
});

/** A phone where the chosen file holds 16 tasks and would remove `removed`. */
export function pickedFileServices(removed = 2): FakeServices {
  const services = new FakeServices();
  services.backup = {
    ...services.backup,
    chooseFile: async () => 'file:///backup.json',
    open: async () => ({ day: FILE.day, count: 16, file: FILE }),
    plan: async () => planOf(removed),
    restore: jest.fn(async () => ({ kind: 'done' as const })),
  };
  return services;
}

export function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

export async function open(services: FakeServices) {
  const toast = jest.fn<(message: string) => void>();
  const close = jest.fn<Nav['close']>();
  const saving = jest.fn<(value: boolean) => void>();
  const nav: Nav = {
    tab: 'today',
    sheets: [],
    go: jest.fn(),
    open: jest.fn(),
    replace: jest.fn(),
    close,
  };
  const { unmount } = await render(
    <ContainerContext.Provider value={services}>
      <ToastContext.Provider value={toast}>
        <NavContext.Provider value={nav}>
          <SheetSaving.Provider value={saving}>
            <RestoreSheet />
          </SheetSaving.Provider>
        </NavContext.Provider>
      </ToastContext.Provider>
    </ContainerContext.Provider>,
  );
  // Past the double tap that may have opened the sheet.
  await wait(500);
  return { toast, close, saving, unmount };
}

export const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
  await wait(0);
};

/** Past the time in which a button that has just appeared takes no tap. */
export const settle = () => wait(500);
