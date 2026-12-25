import { describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { useSetting } from '../../../src/ui/hooks/useSetting';
import { ContainerContext } from '../../../src/ui/services';
import { FakeServices } from '../fakes/fakeServices';

function Morning() {
  return <Text>{`morning ${useSetting('morning') ?? 'not read'}`}</Text>;
}

const show = (services: FakeServices) =>
  render(
    <ContainerContext.Provider value={services}>
      <Morning />
    </ContainerContext.Provider>,
  );

describe('useSetting', () => {
  it('useSetting reads the value and follows the store', async () => {
    const services = new FakeServices();
    await show(services);
    expect(screen.getByText('morning 08:00')).toBeTruthy();

    services.store.settings.morning = '07:30' as never;
    await act(async () => services.store.change([]));

    expect(screen.getByText('morning 07:30')).toBeTruthy();
  });

  it('useSetting keeps the last value when a read fails, and stops listening', async () => {
    const services = new FakeServices();
    const view = await show(services);
    services.store.broken = true;

    await act(async () => services.store.change([]));
    expect(screen.getByText('morning 08:00')).toBeTruthy();
    await view.unmount();

    expect(services.store.listeners.size).toBe(0);
  });
});

describe('useSetting on a screen drawn anew', () => {
  it('useSetting starts with the value last read', async () => {
    const services = new FakeServices();
    await (await show(services)).unmount();
    services.store.broken = true;

    await show(services);

    expect(screen.getByText('morning 08:00')).toBeTruthy();
  });

  it('useSetting tries a failed read once more', async () => {
    jest.useFakeTimers();
    const services = new FakeServices();
    services.store.broken = true;
    await show(services);
    services.store.broken = false;

    await act(async () => void jest.advanceTimersByTime(1000));

    expect(screen.getByText('morning 08:00')).toBeTruthy();
    jest.useRealTimers();
  });
});
