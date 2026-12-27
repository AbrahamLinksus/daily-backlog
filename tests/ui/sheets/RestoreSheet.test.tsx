import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import {
  FilePickerError,
  NotABackupError,
  NotionOfflineError,
  SafetyCopyError,
  StoreBusyError,
} from '../../../src/domain/errors';
import { saveFailedText } from '../../../src/domain/text';
import { restoreText } from '../../../src/domain/textBackup';
import { packText } from '../../../src/domain/textPacks';
import { wait } from '../components/support';
import { pickedFileServices, press, settle, open, planOf } from './restoreSetup';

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

const GOES_BACK = 'Your tasks and settings will go back to how they were in this file.';

const restoreButton = () => screen.getByTestId('restore-confirm');

describe('RestoreSheet choosing a file', () => {
  it('RestoreSheet starts with the note and Choose file only', async () => {
    await open(pickedFileServices());

    expect(screen.getByText(restoreText.note)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeTruthy();
    expect(screen.queryByTestId('restore-confirm')).toBeNull();
  });

  it('RestoreSheet shows the date, count and every title that would be removed', async () => {
    const services = pickedFileServices(3);
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await open(services);

    await press('restore-choose');

    expect(screen.getByText('24 Dec 2026, 16 tasks')).toBeTruthy();
    expect(screen.getByText('These 3 tasks will be removed')).toBeTruthy();
    for (const title of ['Task 1', 'Task 2', 'Task 3']) {
      expect(screen.getByText(title)).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: 'Restore' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(services.backup.restore).not.toHaveBeenCalled();
    expect(screen.getByText(GOES_BACK)).toBeTruthy();
    expect(announce).toHaveBeenCalledWith(
      `24 Dec 2026, 16 tasks. ${GOES_BACK} These 3 tasks will be removed`,
    );
  });
});

describe('RestoreSheet without a file read', () => {
  it('RestoreSheet stays as it was when the picker is closed', async () => {
    const services = pickedFileServices();
    services.backup.chooseFile = async () => null;
    const { toast } = await open(services);

    await press('restore-choose');

    expect(screen.getByRole('button', { name: 'Choose file' })).toBeEnabled();
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('RestoreSheet with a file it cannot use', () => {
  it.each([
    ['a wrong file', new NotABackupError(), restoreText.notABackup],
    ['no internet', new NotionOfflineError('query'), restoreText.needsInternet],
    ['anything else', new Error('secret detail'), restoreText.openFailed],
  ])('RestoreSheet says what is wrong with %s', async (_name, error, words) => {
    const services = pickedFileServices();
    services.backup.open = () => Promise.reject(error);
    await open(services);

    await press('restore-choose');

    expect(screen.getByText(words)).toBeTruthy();
    expect(screen.queryByText(/secret detail/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeEnabled();
  });
});

describe('RestoreSheet with a picker or file that lets it down', () => {
  it('RestoreSheet says so when the picker cannot be used', async () => {
    const services = pickedFileServices();
    services.backup.chooseFile = () => Promise.reject(new FilePickerError('ERR'));
    await open(services);

    await press('restore-choose');

    expect(screen.getByText("The file couldn't be opened. Try again.")).toBeTruthy();
  });

  it('RestoreSheet lets the owner choose again when a file does not answer', async () => {
    const services = pickedFileServices();
    services.backup.open = jest.fn(() => new Promise<never>(() => undefined));
    await open(services);
    await press('restore-choose');
    expect(screen.getByText('Reading the file')).toBeTruthy();
    expect(screen.queryByTestId('restore-choose')).toBeNull();

    await wait(10_000);

    expect(screen.getByText(packText.slow)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeEnabled();
  });
});

describe('RestoreSheet restoring', () => {
  it('RestoreSheet restores what was shown, once for a double tap', async () => {
    const services = pickedFileServices(2);
    await open(services);
    await press('restore-choose');
    await settle();

    await press('restore-confirm');
    await press('restore-confirm').catch(() => undefined);

    expect(services.backup.restore).toHaveBeenCalledTimes(1);
    expect(screen.getByText(restoreText.done)).toBeTruthy();
    expect(screen.queryByTestId('restore-confirm')).toBeNull();
  });

  it('RestoreSheet ignores a tap the moment Restore appears', async () => {
    const services = pickedFileServices(2);
    await open(services);
    await press('restore-choose');

    await press('restore-confirm');

    expect(services.backup.restore).not.toHaveBeenCalled();
  });

  it('RestoreSheet Cancel closes and restores nothing', async () => {
    const services = pickedFileServices(2);
    const { close } = await open(services);
    await press('restore-choose');
    await settle();

    await press('restore-cancel');

    expect(close).toHaveBeenCalled();
    expect(services.backup.restore).not.toHaveBeenCalled();
  });
});

describe('RestoreSheet when the restore does not go through', () => {
  it('RestoreSheet shows a changed list and waits for a new tap', async () => {
    const services = pickedFileServices(2);
    services.backup.restore = jest
      .fn<typeof services.backup.restore>()
      .mockResolvedValueOnce({ kind: 'changed', plan: planOf(3) })
      .mockResolvedValue({ kind: 'done' });
    await open(services);
    await press('restore-choose');
    await settle();

    await press('restore-confirm');

    expect(screen.getByText(restoreText.listChanged)).toBeTruthy();
    expect(screen.getByText('These 3 tasks will be removed')).toBeTruthy();
    // The button has moved: a tap right away does nothing.
    await press('restore-confirm');
    expect(services.backup.restore).toHaveBeenCalledTimes(1);
    await settle();
    await press('restore-confirm');
    expect(screen.getByText(restoreText.done)).toBeTruthy();
  });
});

describe('RestoreSheet with no removals or a failure', () => {
  it('RestoreSheet asks after a changed list even when nothing is left to remove', async () => {
    const services = pickedFileServices(1);
    services.backup.restore = jest.fn(async () => ({ kind: 'changed' as const, plan: planOf(0) }));
    await open(services);
    await press('restore-choose');
    await settle();

    await press('restore-confirm');

    expect(screen.getByText('No tasks will be removed.')).toBeTruthy();
    expect(restoreButton()).toBeTruthy();
    expect(services.backup.restore).toHaveBeenCalledTimes(1);
  });
});

/** The file is chosen, and its question has stood long enough to take a tap. */
async function chosenWithNothingToRemove() {
  const services = pickedFileServices(0);
  const drawn = await open(services);
  await press('restore-choose');
  await settle();
  return { services, ...drawn };
}

describe('RestoreSheet with nothing to remove', () => {
  it('RestoreSheet with nothing to remove asks, and restores nothing by itself', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const { services } = await chosenWithNothingToRemove();

    await wait(60_000);

    expect(services.backup.restore).not.toHaveBeenCalled();
    expect(screen.getByText('24 Dec 2026, 16 tasks')).toBeTruthy();
    expect(screen.getByText(GOES_BACK)).toBeTruthy();
    expect(screen.getByText('No tasks will be removed.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restore' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
    expect(announce).toHaveBeenCalledWith(
      `24 Dec 2026, 16 tasks. ${GOES_BACK} No tasks will be removed.`,
    );
  });
});

describe('RestoreSheet answered with nothing to remove', () => {
  it('RestoreSheet with nothing to remove restores after the tap on Restore', async () => {
    const { services } = await chosenWithNothingToRemove();

    await press('restore-confirm');

    expect(services.backup.restore).toHaveBeenCalledTimes(1);
    expect(screen.getByText(restoreText.done)).toBeTruthy();
    expect(screen.queryByText(GOES_BACK)).toBeNull();
    expect(screen.queryByTestId('restore-confirm')).toBeNull();
  });

  it('RestoreSheet with nothing to remove restores nothing on Cancel', async () => {
    const { services, close, unmount } = await chosenWithNothingToRemove();

    await press('restore-cancel');
    await unmount();
    await wait(1000);

    expect(close).toHaveBeenCalledTimes(1);
    expect(services.backup.restore).not.toHaveBeenCalled();
  });
});

describe('RestoreSheet when the restore fails', () => {
  it.each([
    ['the copy', new SafetyCopyError(), restoreText.safetyCopyFailed],
    ['internet', new NotionOfflineError('query'), restoreText.needsInternet],
    ['the store', new StoreBusyError(), saveFailedText],
  ])('RestoreSheet keeps the list and says so when %s fails', async (_name, error, words) => {
    const services = pickedFileServices(2);
    services.backup.restore = () => Promise.reject(error);
    await open(services);
    await press('restore-choose');
    await settle();

    await press('restore-confirm');

    expect(screen.getByText(words)).toBeTruthy();
    expect(screen.getByText('Task 2')).toBeTruthy();
    expect(restoreButton()).toBeEnabled();
  });
});
