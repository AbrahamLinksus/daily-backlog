import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { taskFeed } from '../../../src/ui/hooks/taskFeed';
import { useTasks } from '../../../src/ui/hooks/useTasks';
import { ContainerContext } from '../../../src/ui/services';
import { FakeServices, task } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';
import { wait } from '../components/support';

let phone: ReturnType<typeof fakePhone>;
let services: FakeServices;

beforeEach(() => {
  jest.restoreAllMocks();
  phone = fakePhone();
  services = new FakeServices();
});

function Count({ name }: { name: string }) {
  return <Text>{`${name} ${useTasks().length}`}</Text>;
}

const two = (
  <>
    <Count name="a" />
    <Count name="b" />
  </>
);
const show = () =>
  render(<ContainerContext.Provider value={services}>{two}</ContainerContext.Provider>);

describe('useTasks', () => {
  it('useTasks follows the store with one listener for all screens', async () => {
    await show();

    await act(async () => services.store.change([task(1)]));

    expect(screen.getByText('a 1')).toBeTruthy();
    expect(screen.getByText('b 1')).toBeTruthy();
    expect(services.store.listeners.size).toBe(1);
  });

  it('useTasks stops listening when the last screen goes', async () => {
    const view = await show();

    await view.unmount();

    expect(services.store.listeners.size).toBe(0);
    expect(phone.states.size).toBe(0);
  });
});

describe('useTasks reading', () => {
  it('useTasks keeps the last tasks when a read fails, and reads again on return', async () => {
    services.store.tasks = [task(1)];
    await show();
    services.store.broken = true;
    await act(async () => services.store.change([task(1), task(2)]));
    expect(screen.getByText('a 1')).toBeTruthy();

    services.store.broken = false;
    await phone.appState('background');
    await phone.appState('active');

    expect(screen.getByText('a 2')).toBeTruthy();
  });

  it('useTasks takes only the latest of two reads', async () => {
    const answers: ((tasks: ReturnType<typeof task>[]) => void)[] = [];
    services.store.all = () => new Promise((done) => answers.push(done));
    await show();

    await act(async () => services.store.change([]));
    await act(async () => answers[1]?.([task(1), task(2)]));
    await act(async () => answers[0]?.([task(1)]));

    expect(screen.getByText('a 2')).toBeTruthy();
  });
});

describe('taskFeed failing and starting', () => {
  it('taskFeed reads once for the start and the first screen', async () => {
    await taskFeed(services.store).load();

    await show();

    expect(services.store.reads).toBe(1);
  });

  it('taskFeed hears a change made between the first read and the first screen', async () => {
    await taskFeed(services.store).load();
    await act(async () => services.store.change([task(1)]));

    await show();

    expect(screen.getByText('a 1')).toBeTruthy();
  });

  it('useTasks tries a failed read once more after a short wait, and only once', async () => {
    jest.useFakeTimers();
    await show();
    services.store.broken = true;
    await act(async () => services.store.change([task(1)]));
    const failed = services.store.reads;

    services.store.broken = false;
    await wait(1000);
    expect(screen.getByText('a 1')).toBeTruthy();
    services.store.broken = true;
    await act(async () => services.store.change([]));
    await wait(5000);

    expect(services.store.reads).toBe(failed + 3);
    jest.useRealTimers();
  });
});
