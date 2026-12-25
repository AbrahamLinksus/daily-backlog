import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';

import { dayOf } from '../../../src/domain/dates';
import { useNow } from '../../../src/ui/hooks/useNow';
import { ContainerContext } from '../../../src/ui/services';
import { wait } from '../components/support';
import { FakeServices } from '../fakes/fakeServices';
import { fakePhone } from '../fakes/phone';

let phone: ReturnType<typeof fakePhone>;
let services: FakeServices;

beforeEach(() => {
  jest.useFakeTimers();
  jest.restoreAllMocks();
  phone = fakePhone();
  services = new FakeServices();
});

afterEach(() => {
  jest.useRealTimers();
});

const drawn = jest.fn();

function Clock() {
  const now = useNow();
  useEffect(() => {
    drawn();
  });
  return <Text>{`${now.day} ${now.time}`}</Text>;
}

const show = () =>
  render(
    <ContainerContext.Provider value={services}>
      <Clock />
    </ContainerContext.Provider>,
  );

describe('useNow', () => {
  const eve = dayOf(2026, 12, 24);

  it('useNow changes at the start of the next minute, not before', async () => {
    services.clock.set(eve, 14, 10, 45_000);
    await show();
    services.clock.set(eve, 14, 11, 60_000);

    await wait(14_999);
    expect(screen.getByText('2026-12-24 14:10')).toBeTruthy();
    await wait(1);

    expect(screen.getByText('2026-12-24 14:11')).toBeTruthy();
  });

  it('useNow goes on minute by minute, and past midnight', async () => {
    services.clock.set(eve, 23, 58);
    await show();

    services.clock.set(eve, 23, 59, 60_000);
    await wait(60_000);
    services.clock.set(dayOf(2026, 12, 25), 0, 0, 120_000);
    await wait(60_000);

    expect(screen.getByText('2026-12-25 00:00')).toBeTruthy();
  });
});

describe('useNow on return and at the end', () => {
  it('useNow does not draw again while the minute and day stay', async () => {
    await show();
    const before = drawn.mock.calls.length;

    await wait(60_000);
    await phone.appState('active');

    expect(drawn).toHaveBeenCalledTimes(before);
  });

  it('useNow reads the clock again on return, as after a clock or zone change', async () => {
    await show();
    services.clock.set(dayOf(2026, 12, 26), 7, 30);

    await phone.appState('background');
    expect(screen.getByText('2026-12-24 14:10')).toBeTruthy();
    await phone.appState('active');

    expect(screen.getByText('2026-12-26 07:30')).toBeTruthy();
  });

  it('useNow leaves no timer and no listener behind', async () => {
    const view = await show();
    const read = jest.spyOn(services.clock, 'now');

    await view.unmount();
    await wait(180_000);

    expect(read).not.toHaveBeenCalled();
    expect(phone.states.size).toBe(0);
  });
});

describe('useNow on two screens', () => {
  it('useNow runs one timer for both, so that both change together', async () => {
    await render(
      <ContainerContext.Provider value={services}>
        <Clock />
        <Clock />
      </ContainerContext.Provider>,
    );

    expect(phone.states.size).toBe(1);
  });
});
