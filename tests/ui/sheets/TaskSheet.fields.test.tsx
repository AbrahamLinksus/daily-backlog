/** The deadline, the done button and the layout. */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, screen } from '@testing-library/react-native';

import { styleOf } from '../components/support';
import { FRIDAY, ID, open, openEarly, press, SUNDAY } from './taskSheetSetup';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

const mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

beforeEach(() => {
  jest.useFakeTimers();
  Object.assign(mockWindow, { width: 390, fontScale: 1 });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('TaskSheet deadline', () => {
  it('TaskSheet keeps the deadline when the dialog is closed or cannot be shown', async () => {
    const { services, unsaved } = await open({ deadline: SUNDAY });

    await press('deadline-pick');
    services.dialogs.pickDate = () =>
      Promise.reject(Object.assign(new Error('no'), { code: 'ERR_DIALOG' }));
    await press('deadline-pick');

    expect(screen.getByText('Sunday 27 Dec')).toBeTruthy();
    expect(screen.getByTestId('deadline-pick')).toBeEnabled();
    expect(unsaved).not.toHaveBeenCalled();
  });

  it('TaskSheet saves a cleared deadline', async () => {
    const { edit } = await open({ deadline: SUNDAY });

    await press('deadline-clear');
    await press('task-save');

    expect(edit).toHaveBeenCalledWith(ID, expect.objectContaining({ deadline: null }));
  });
});

describe('TaskSheet and a deadline changed during the dialog', () => {
  it('TaskSheet keeps a choice that matches the deadline from before the dialog', async () => {
    const { services, edit, storeChange } = await open({ deadline: SUNDAY });
    let choose = () => undefined as void;
    services.dialogs.pickDate = () => new Promise((resolve) => (choose = () => resolve(SUNDAY)));

    await press('deadline-pick');
    await storeChange({ deadline: FRIDAY });
    await act(async () => choose());
    await press('task-save');

    expect(edit).toHaveBeenCalledWith(ID, expect.objectContaining({ deadline: SUNDAY }));
  });
});

describe('TaskSheet done button and layout', () => {
  it('TaskSheet puts the pun over Mark as done, and none with plain labels', async () => {
    const pun = { done: 'Pipe dream', snooze: '', tomorrow: '', pick: '' };
    await open({ labels: pun });
    expect(screen.getByText('Pipe dream')).toBeTruthy();
    await screen.unmount();

    await open({ labels: pun, plainLabels: true });

    expect(screen.queryByText('Pipe dream')).toBeNull();
    expect(screen.getByText('Mark as done')).toBeTruthy();
  });

  it.each([
    ['320 dp', 320, 1, undefined],
    ['200% text', 390, 2, undefined],
    ['a usual phone', 390, 1, 'row'],
  ])('TaskSheet lays out its buttons at %s', async (_, width, fontScale, direction) => {
    Object.assign(mockWindow, { width, fontScale });

    await open({ day: FRIDAY });

    expect(styleOf('task-choices').flexDirection).toBe(direction);
  });
});

describe('TaskSheet and a date that comes back to a covered or new sheet', () => {
  it('TaskSheet keeps the date chosen in the dialog', async () => {
    const { services } = await openEarly();
    services.dialogs.pickDate = async () => SUNDAY;

    await press('deadline-pick');

    expect(screen.getByText('Sunday 27 Dec')).toBeTruthy();
  });
});
