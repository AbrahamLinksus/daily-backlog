import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { Button } from '../../../src/ui/components/Button';
import { Press } from '../../../src/ui/components/Press';
import { DOUBLE_TAP_MS } from '../../../src/ui/components/useOnce';
import { motion, resetMotion } from '../reanimatedMock';
import { followMotion, styleOf, touch, wait } from './support';

type Mocks = typeof import('../reanimatedMock');

jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('../reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
  followMotion();
});
afterEach(() => {
  jest.useRealTimers();
});

const button = () => screen.getByTestId('it');
const show = (onPress: () => void | Promise<unknown>, extra = {}) => (
  <Press onPress={onPress} testID="it" label="Go" {...extra}>
    <Text>Go</Text>
  </Press>
);

describe('Press', () => {
  it('Press on a quick double tap runs the action once', async () => {
    const onPress = jest.fn<() => void>();
    await render(show(onPress));

    await fireEvent.press(button());
    await fireEvent.press(button());
    expect(onPress).toHaveBeenCalledTimes(1);
    await wait(DOUBLE_TAP_MS);
    await fireEvent.press(button());

    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('Press while its promise is pending is busy and takes no taps', async () => {
    let finish = () => undefined as void;
    const onPress = jest.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    await render(show(onPress));

    await fireEvent.press(button());
    await wait(DOUBLE_TAP_MS * 3);
    await fireEvent.press(button());

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(button()).toBeBusy();
    expect(button()).toBeDisabled();
    expect(styleOf('it-face').opacity).toBeUndefined();
    await act(async () => finish());
    expect(button()).not.toBeBusy();
    expect(button()).toBeEnabled();
  });
});

describe('Press switched off and sized', () => {
  it('Press is free again after its promise is rejected', async () => {
    let fail = () => undefined as void;
    const onPress = jest.fn(
      () => new Promise<void>((_, reject) => (fail = () => reject(new Error('no')))),
    );
    await render(show(onPress));
    await fireEvent.press(button());
    await wait(DOUBLE_TAP_MS);

    await act(async () => fail());
    expect(button()).not.toBeBusy();
    await fireEvent.press(button());

    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it.each([
    [{ disabled: true }, 0.4],
    [{ busy: true }, undefined],
  ])('Press with %o takes no taps and has opacity %s', async (off, opacity) => {
    const onPress = jest.fn<() => void>();
    await render(show(onPress, off));

    await fireEvent.press(button());

    expect(onPress).not.toHaveBeenCalled();
    expect(button()).toBeDisabled();
    expect(styleOf('it-face').opacity).toBe(opacity);
  });
});

describe('Press touch area', () => {
  it('Press takes touches on at least 48 dp each way', async () => {
    await render(show(jest.fn<() => void>()));

    expect(styleOf('it')).toMatchObject({ minWidth: 48, minHeight: 48 });
  });

  it('Press gives back in margin what its touch area adds, so that nothing moves', async () => {
    await render(show(jest.fn<() => void>()));

    expect(styleOf('it')).toMatchObject({ paddingVertical: 2, marginVertical: -2 });
  });
});

describe('Press feedback', () => {
  it('Press shrinks to 95% with a ripple from the finger, then clears it', async () => {
    const onPress = jest.fn<() => void>();
    await render(show(onPress));
    await fireEvent(screen.getByTestId('it-face'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 50 } },
    });

    await fireEvent(button(), 'pressIn', touch(30, 20));
    expect(styleOf('ripple')).toMatchObject({ width: 200, left: -70, top: -80 });
    await wait(180);
    await screen.rerender(show(onPress));
    expect(styleOf('it-face').transform).toEqual([{ scale: 0.95 }]);
    await wait(500);

    expect(screen.queryByTestId('ripple')).toBeNull();
  });

  it('Press with reduced motion shrinks at once and has no ripple', async () => {
    motion.reduced = true;
    const onPress = jest.fn<() => void>();
    await render(show(onPress));

    await fireEvent(button(), 'pressIn', touch(30, 20));
    await screen.rerender(show(onPress));

    expect(screen.queryByTestId('ripple')).toBeNull();
    expect(styleOf('it-face').transform).toEqual([{ scale: 0.95 }]);
  });
});

describe('Press with a keyboard', () => {
  it('Press outlines itself while it has the focus', async () => {
    await render(show(jest.fn<() => void>()));

    await fireEvent(button(), 'focus');
    expect(styleOf('it-face')).toMatchObject({ outlineWidth: 3, outlineOffset: 2 });
    await fireEvent(button(), 'blur');

    expect(styleOf('it-face').outlineWidth).toBeUndefined();
  });
});

describe('Button', () => {
  it('Button reads its spoken name and acts', async () => {
    const onPress = jest.fn<() => void>();
    await render(<Button label="Save" spoken="Save the task" testID="save" onPress={onPress} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Save the task' }));

    expect(onPress).toHaveBeenCalled();
  });
});
