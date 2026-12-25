import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { Root } from '../../src/ui/Root';
import { FakeServices } from './fakeServices';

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
