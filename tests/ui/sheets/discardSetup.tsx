/** Steps that the discard question's tests share. Each file does its own `jest.mock`. */
import { jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { Root } from '../../../src/ui/Root';
import { wait } from '../components/support';
import { FakeServices, task, taskId } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';
import { heading, hidden, modal, openSheet, press } from '../fakes/shell';

// The fake clock stands on Thursday 24 December.
export const FRIDAY = 'day-2026-12-25';
const answer = async () => ({ task: null, message: 'Saved' });

export async function start() {
  const phone = fakePhone();
  const services = new FakeServices();
  services.store.tasks = [task(1, { title: 'Call the plumber' })];
  const edit = jest.fn<FakeServices['actions']['edit']>(async (_, patch) => {
    services.store.change(services.store.tasks.map((t) => ({ ...t, ...patch })));
    return { task: null, message: 'Saved' };
  });
  const remove = jest.fn<FakeServices['actions']['remove']>(async () => {
    services.store.change([]);
    return { task: null, message: 'Deleted' };
  });
  Object.assign(services.actions, { edit, remove, add: answer, schedule: answer });
  await render(<Root open={async () => services} />);
  await wait(500);
  return { phone, services, edit, remove };
}

export const question = () => heading('Discard what you typed?');
export const valueOf = (testID: string) => screen.getByTestId(testID, hidden).props.value as string;
export const type = (testID: string, text: string) =>
  fireEvent.changeText(screen.getByTestId(testID), text);
export const back = async () => {
  await act(async () => modal()?.props.onRequestClose());
  await wait(500);
};
export const openTask = async () => {
  await openSheet({ k: 'task', id: taskId(1) });
  await wait(500);
};
export const addWithText = async () => {
  await press('add-task');
  await type('add-title', 'Water the plants');
};
