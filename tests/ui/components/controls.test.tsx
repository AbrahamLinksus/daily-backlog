import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Day } from '../../../src/domain/dates';
import { DayPicker } from '../../../src/ui/components/DayPicker';
import { SwitchRow } from '../../../src/ui/components/SwitchRow';
import { resetMotion } from '../reanimatedMock';

type Mocks = typeof import('../reanimatedMock');

let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };

jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('../reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
  mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
});
afterEach(() => {
  jest.useRealTimers();
});

const days = [
  { day: '2026-12-24' as Day, count: 2 },
  { day: '2026-12-25' as Day, count: 0 },
];
const picker = (props: Partial<Parameters<typeof DayPicker>[0]> = {}) => (
  <DayPicker
    days={days}
    selected={days[0]?.day ?? null}
    later={false}
    onSelect={() => undefined}
    onLater={() => undefined}
    {...props}
  />
);
const widthOfCells = () => JSON.stringify(screen.toJSON()).match(/"width":"([\d.]+%)"/)?.[1];

describe('DayPicker', () => {
  it('DayPicker names each day with its load and marks the chosen one', async () => {
    const onSelect = jest.fn();
    const onLater = jest.fn();
    await render(picker({ onSelect, onLater }));

    expect(screen.getByRole('button', { name: 'Thursday 24 Dec, 2 tasks' })).toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: 'Friday 25 Dec, Free' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Later, Calendar' }));

    expect(onSelect).toHaveBeenCalledWith('2026-12-25');
    expect(onLater).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Later, Calendar' })).not.toBeSelected();
  });

  it('DayPicker when disabled takes no taps', async () => {
    const onSelect = jest.fn();
    await render(picker({ onSelect, disabled: true }));

    await fireEvent.press(screen.getByTestId('day-2026-12-25'));

    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('DayPicker columns', () => {
  it.each([
    [390, 1, '25%'],
    [350, 1, '25%'],
    [349, 1, '33.333333333333336%'],
    [320, 1, '33.333333333333336%'],
    [240, 1, '33.333333333333336%'],
    [239, 1, '50%'],
    [390, 1.3, '33.333333333333336%'],
    [390, 2, '50%'],
  ])('DayPicker %i wide at text scale %i has cells %s wide', async (width, fontScale, cell) => {
    mockWindow = { width, height: 700, scale: 2, fontScale };

    await render(picker());

    expect(widthOfCells()).toBe(cell);
  });
});

describe('SwitchRow', () => {
  it('SwitchRow is a switch with its title, note and state', async () => {
    const onChange = jest.fn<(on: boolean) => void>();
    await render(<SwitchRow title="Reminders" note="On this phone" on onChange={onChange} />);
    const control = screen.getByRole('switch', { name: 'Reminders' });

    expect(control).toBeChecked();
    expect(control.props.accessibilityHint).toBe('On this phone');
    await fireEvent.press(control);
    await fireEvent.press(control);

    expect(onChange.mock.calls).toEqual([[false]]);
  });

  it.each(['disabled', 'busy'] as const)('SwitchRow when %s does not change', async (state) => {
    const onChange = jest.fn<(on: boolean) => void>();
    await render(
      <SwitchRow title="Reminders" on={false} onChange={onChange} {...{ [state]: true }} />,
    );

    await fireEvent.press(screen.getByRole('switch'));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('switch')).toBeDisabled();
    expect(screen.getByRole('switch')).not.toBeChecked();
  });
});
