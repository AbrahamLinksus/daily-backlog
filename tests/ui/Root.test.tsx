import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Root } from '../../src/ui/Root';
import { FakeServices } from './fakes/fakeServices';

type Mocks = typeof import('./reanimatedMock');

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('./reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('./reanimatedMock').reanimated,
);

// A stand-in, so that building Today never changes this file.
jest.mock('../../src/ui/today/TodayScreen', () => ({
  TodayScreen: () => {
    const { TodayStandIn } =
      jest.requireActual<typeof import('./fakes/standIns')>('./fakes/standIns');
    return <TodayStandIn />;
  },
}));

describe('Root', () => {
  it('Root while the app starts shows its name and a spinner', async () => {
    await render(<Root open={() => new Promise(() => undefined)} />);

    expect(screen.getByText('Daily Backlog')).toBeTruthy();
    expect(screen.getByTestId('starting')).toBeTruthy();
  });

  it('Root after a start shows Today', async () => {
    await render(<Root open={async () => new FakeServices()} />);

    expect(screen.getByTestId('today-screen')).toBeTruthy();
  });

  it('Root after a failed start offers to try again, without the error itself', async () => {
    let fail = true;
    const open = async () => {
      if (fail) throw new Error('secret detail');
      return new FakeServices();
    };
    await render(<Root open={open} />);
    expect(screen.getByText('The app could not start.')).toBeTruthy();
    expect(screen.queryByText(/secret/)).toBeNull();

    fail = false;
    await fireEvent.press(screen.getByTestId('start-retry'));

    expect(screen.getByTestId('today-screen')).toBeTruthy();
  });
});

describe('Root after a failed start', () => {
  // Jest lays nothing out: on a phone a face that may grow takes the height its column has spare.
  it('Root keeps the try again button from stretching', async () => {
    await render(<Root open={() => Promise.reject(new Error('no'))} />);

    const face = screen.getByTestId('start-retry-face');

    expect(StyleSheet.flatten(face.props.style)).toMatchObject({ flexGrow: 0 });
  });
});

describe('Root and the store', () => {
  it('Root whose tasks cannot be read says the start failed', async () => {
    const services = new FakeServices();
    services.store.broken = true;

    await render(<Root open={async () => services} />);

    expect(screen.getByText('The app could not start.')).toBeTruthy();
    expect(screen.queryByText(/secret/)).toBeNull();
  });
});

describe('Root in any language', () => {
  it('Root turns off the swap of left and right in right-to-left languages', async () => {
    const swap = jest.fn();

    jest.isolateModules(() => {
      const { I18nManager } = jest.requireActual<typeof import('react-native')>('react-native');
      jest.spyOn(I18nManager, 'swapLeftAndRightInRTL').mockImplementation(swap);
      jest.requireActual('../../src/ui/Root');
    });

    expect(swap).toHaveBeenCalledWith(false);
  });
});
