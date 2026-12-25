import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import { useLiveReducedMotion } from '../../../src/ui/hooks/useLiveReducedMotion';
import { fakePhone } from '../fakes/phone';
import { motion, resetMotion } from '../reanimatedMock';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

let phone: ReturnType<typeof fakePhone>;

beforeEach(() => {
  jest.restoreAllMocks();
  resetMotion();
  phone = fakePhone();
});

function Control({ name }: { name: string }) {
  return <Text>{`${name} ${useLiveReducedMotion()}`}</Text>;
}

const controls = (...names: string[]) => (
  <>
    {names.map((name) => (
      <Control key={name} name={name} />
    ))}
  </>
);
const change = (reduced: boolean) =>
  act(async () => phone.motions.forEach((listener) => listener(reduced)));

describe('useLiveReducedMotion', () => {
  it('useLiveReducedMotion listens once for all controls, and not after they are gone', async () => {
    const read = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled');
    read.mockClear();

    const view = await render(controls('a', 'b', 'c'));

    expect([phone.motions.size, phone.states.size]).toEqual([1, 1]);
    expect(read).toHaveBeenCalledTimes(1);

    await view.unmount();

    expect([phone.motions.size, phone.states.size]).toEqual([0, 0]);
  });

  it('useLiveReducedMotion gives a control drawn later the present setting at once', async () => {
    const view = await render(controls('a'));
    await change(true);
    const seen: boolean[] = [];
    function Late() {
      seen.push(useLiveReducedMotion());
      return null;
    }

    await view.rerender(
      <>
        {controls('a')}
        <Late />
      </>,
    );

    expect(seen[0]).toBe(true);
  });
});

describe('useLiveReducedMotion reading', () => {
  it('useLiveReducedMotion does not let an older read undo a newer change', async () => {
    let answer: (reduced: boolean) => void = () => undefined;
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockImplementation(() => new Promise((done) => (answer = done)));
    await render(controls('a'));

    await change(true);
    await act(async () => answer(false));

    expect(screen.getByText('a true')).toBeTruthy();
  });

  it('useLiveReducedMotion reads again on return', async () => {
    await render(controls('a'));
    motion.reduced = true;

    await phone.appState('active');

    expect(screen.getByText('a true')).toBeTruthy();
  });
});
