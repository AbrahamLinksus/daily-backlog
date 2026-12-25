import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { Toast, TOAST_MS } from '../../../src/ui/components/Toast';
import { motion, resetMotion } from '../reanimatedMock';
import { followMotion, styleOf, wait } from './support';

type Mocks = typeof import('../reanimatedMock');

jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('../reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

let announce: ReturnType<typeof jest.spyOn>;
let recommended = (ms: number) => ms;

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
  followMotion();
  recommended = (ms) => ms;
  announce = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => undefined);
  announce.mockClear();
  jest
    .spyOn(AccessibilityInfo, 'getRecommendedTimeoutMillis')
    .mockImplementation(async (ms) => recommended(ms));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const hide = jest.fn<() => void>();
beforeEach(() => {
  hide.mockClear();
});

const toast = (id: number) => <Toast id={id} message="Saved" above={74} onHide={hide} />;

describe('Toast', () => {
  it('Toast without a message shows nothing', async () => {
    await render(<Toast id={1} message={null} above={74} onHide={hide} />);

    expect(screen.queryByTestId('toast')).toBeNull();
    expect(announce).not.toHaveBeenCalled();
  });

  it('Toast is announced, sits above the tab bar and hides after its time', async () => {
    await render(<Toast id={1} message="Deleted" above={74} onHide={hide} />);

    expect(announce).toHaveBeenCalledWith('Deleted');
    expect(styleOf('toast').bottom).toBe(95);
    expect(screen.getByTestId('toast').props.pointerEvents).toBe('box-none');
    await wait(TOAST_MS - 1);
    expect(hide).not.toHaveBeenCalled();
    await wait(1);

    expect(hide).toHaveBeenCalledTimes(1);
  });
});

describe('Toast over a sheet', () => {
  it('Toast stands at the top, is announced and lets taps through to what is under it', async () => {
    await render(<Toast id={1} message="Saved" above={24} atTop onHide={hide} />);

    const { top, bottom } = styleOf('toast');

    expect([top, bottom]).toEqual([32, undefined]);
    expect(screen.getByTestId('toast').props.pointerEvents).toBe('none');
    expect(announce).toHaveBeenCalledWith('Saved');
  });
});

describe('Toast when the phone asks for more time', () => {
  it('Toast stays as long as the phone asks', async () => {
    recommended = () => 10_000;
    await render(<Toast id={1} message="Saved" above={74} onHide={hide} />);

    await wait(TOAST_MS);
    expect(hide).not.toHaveBeenCalled();
    await wait(10_000);

    expect(hide).toHaveBeenCalledTimes(1);
  });
});

describe('Toast shown again', () => {
  it('Toast with a new id starts again, with the same words', async () => {
    await render(toast(1));
    await wait(TOAST_MS - 100);

    await screen.rerender(toast(2));
    await wait(TOAST_MS - 100);

    expect(hide).not.toHaveBeenCalled();
    expect(announce).toHaveBeenCalledTimes(2);
  });

  it('Toast slides up, or appears at once with reduced motion', async () => {
    const box = () => JSON.stringify(screen.toJSON());
    await render(toast(1));
    expect(box()).toContain('"translateY":20');

    motion.reduced = true;
    await screen.unmount();
    await render(toast(2));

    expect(box()).toContain('"translateY":0');
  });
});
