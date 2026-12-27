import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Pressable, Text } from 'react-native';

import type { Clock24 } from '../../../src/domain/dates';

import { saveFailedText } from '../../../src/domain/text';
import { ToastContext } from '../../../src/ui/nav/ToastContext';
import { ContainerContext } from '../../../src/ui/services';
import { useSavedSetting } from '../../../src/ui/sheets/settings/useSavedSetting';
import { wait } from '../components/support';
import { FakeServices } from '../fakes/fakeServices';

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

type Save = (value: boolean) => Promise<{ message: string }>;
type SaveTime = (value: Clock24) => Promise<{ message: string }>;

const clock = (time: string) => time as Clock24;

function TimeProbe({ save }: { save: SaveTime }) {
  const { value, change } = useSavedSetting('morning', save);
  const next = value === '09:00' ? '10:00' : '09:00';
  return (
    <Pressable onPress={() => void change(clock(next))} testID="flip">
      <Text testID="value">{value}</Text>
    </Pressable>
  );
}

function Probe({ save }: { save: Save }) {
  const { value, change } = useSavedSetting('remindersOn', save);
  return (
    <Pressable onPress={() => void change(!value)} testID="flip">
      <Text testID="value">{String(value)}</Text>
    </Pressable>
  );
}

const shown = () => screen.getByTestId('value').props.children;
const flip = async () => {
  await fireEvent.press(screen.getByTestId('flip'));
  await wait(0);
};

async function draw(probe: ReactElement) {
  const services = new FakeServices();
  services.store.settings.remindersOn = false;
  services.store.settings.morning = clock('08:00');
  await render(
    <ContainerContext.Provider value={services}>
      <ToastContext.Provider value={() => undefined}>{probe}</ToastContext.Provider>
    </ContainerContext.Provider>,
  );
  await wait(0);
  return services;
}

describe('useSavedSetting', () => {
  it('useSavedSetting keeps the saved value when the next save fails before the store is read again', async () => {
    const save = jest
      .fn<Save>()
      .mockResolvedValueOnce({ message: 'Saved' })
      .mockResolvedValueOnce({ message: saveFailedText });
    await draw(<Probe save={save} />);

    await flip();
    await flip();

    expect(shown()).toBe('true');
  });

  it('useSavedSetting shows what the store says when it was read again during a failing save', async () => {
    let fail: () => void = () => undefined;
    const save = jest
      .fn<SaveTime>()
      .mockResolvedValueOnce({ message: 'Saved' })
      .mockImplementationOnce(
        () => new Promise((resolve) => (fail = () => resolve({ message: saveFailedText }))),
      );
    const services = await draw(<TimeProbe save={save} />);
    await flip();
    await flip();

    // Changed from elsewhere, as by a restore.
    services.store.settings.morning = clock('07:00');
    await act(async () => services.store.change([]));
    await wait(0);
    await act(async () => fail());
    await wait(0);

    expect(shown()).toBe('07:00');
  });
});
