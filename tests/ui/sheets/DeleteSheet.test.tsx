/** Delete, in the real shell with the real Task sheet under it (US-16). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { saveFailedText } from '../../../src/domain/text';
import { Root } from '../../../src/ui/Root';
import { wait } from '../components/support';
import { FakeServices, task, taskId } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';
import { heading, hidden, openSheet, press, sheetsOpen } from '../fakes/shell';
import { resetMotion } from '../reanimatedMock';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('../reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
}));
jest.mock('../../../src/ui/today/TodayScreen', () => ({
  TodayScreen: () =>
    jest.requireActual<typeof import('../fakes/standIns')>('../fakes/standIns').TodayStandIn(),
}));

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function start() {
  fakePhone();
  const services = new FakeServices();
  services.store.tasks = [task(1, { title: 'Call the plumber' })];
  const remove = jest.fn<FakeServices['actions']['remove']>(async () => {
    services.store.change([]);
    return { task: null, message: 'Deleted' };
  });
  services.actions.remove = remove;
  await render(<Root open={async () => services} />);
  await wait(500);
  await openSheet({ k: 'task', id: taskId(1) });
  await wait(500);
  return { services, remove };
}

const question = () => heading('Delete this task?');
const notes = () => screen.getByTestId('task-notes', hidden).props.value as string;

describe('DeleteSheet', () => {
  it('DeleteSheet names the task', async () => {
    await start();

    await press('task-delete');

    expect(question()).toBeTruthy();
    expect(
      screen.getByText('“Call the plumber” will be removed from the app and from Notion.'),
    ).toBeTruthy();
  });

  it('DeleteSheet changes nothing on Cancel, and the typed text is still there', async () => {
    const { remove } = await start();
    await fireEvent.changeText(screen.getByTestId('task-notes'), 'Bathroom');

    await press('task-delete');
    await press('delete-cancel');

    expect(remove).not.toHaveBeenCalled();
    expect(question()).toBeNull();
    expect(notes()).toBe('Bathroom');
  });

  it('DeleteSheet ignores the second tap of the double tap that opened it', async () => {
    const { remove } = await start();

    await fireEvent.press(screen.getByTestId('task-delete'));
    await wait(100);
    await fireEvent.press(screen.getByTestId('delete-confirm'));
    await wait(500);

    expect(remove).not.toHaveBeenCalled();
    expect(question()).toBeTruthy();
  });
});

describe('DeleteSheet confirming', () => {
  it('DeleteSheet deletes once and both sheets close', async () => {
    const { remove } = await start();

    await press('task-delete');
    await press('delete-confirm');

    expect(remove.mock.calls).toEqual([[taskId(1)]]);
    expect(sheetsOpen()).toBe(0);
    expect(screen.getByText('Deleted')).toBeTruthy();
  });

  it('DeleteSheet stays open and says so when deleting fails', async () => {
    const { remove } = await start();
    remove.mockImplementation(async () => ({ task: null, message: saveFailedText }));

    await press('task-delete');
    await press('delete-confirm');

    expect(question()).toBeTruthy();
    expect(screen.getByText(saveFailedText)).toBeTruthy();
  });

  it('DeleteSheet and the Task sheet close when the task is deleted elsewhere', async () => {
    const { services } = await start();
    await press('task-delete');

    await act(async () => services.store.change([]));

    expect(sheetsOpen()).toBe(0);
  });
});

describe('DeleteSheet while deleting', () => {
  it('DeleteSheet disables Cancel and deletes once', async () => {
    const { remove } = await start();
    remove.mockImplementation(() => new Promise(() => undefined));
    await press('task-delete');

    await press('delete-confirm');
    await press('delete-confirm');

    expect(screen.getByTestId('delete-cancel')).toBeDisabled();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
