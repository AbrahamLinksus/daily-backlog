/** The bar's layout: it grows by its rows and keeps the bottom inset below them. */
import { describe, expect, it, jest } from '@jest/globals';
import { render, screen, within } from '@testing-library/react-native';

import { TabBar } from '../../../src/ui/nav/TabBar';
import { styleOf } from '../components/support';

type Mocks = typeof import('../reanimatedMock');

let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

async function show(width: number, fontScale: number) {
  mockWindow = { width, height: 640, scale: 2, fontScale };
  await render(
    <TabBar
      onAdd={jest.fn()}
      onLayout={jest.fn()}
      onTab={jest.fn()}
      safeBottom={48}
      side={20}
      tab="today"
    />,
  );
  return screen.getAllByTestId('tab-row');
}

describe('TabBar', () => {
  it.each([
    [320, 1],
    [411, 1.5],
    [914, 2],
  ])('TabBar %i wide at text size %d is one row', async (width, fontScale) => {
    expect(await show(width, fontScale)).toHaveLength(1);
  });

  it.each([320, 411])('TabBar %i wide at 200%% text has the + in a second row', async (width) => {
    const [upper, lower] = await show(width, 2);

    expect(within(upper as never).getAllByRole('tab')).toHaveLength(2);
    expect(within(lower as never).getByRole('tab', { name: 'Week' })).toBeTruthy();
    expect(within(lower as never).getByRole('button', { name: 'Add task' })).toBeTruthy();
  });

  it('TabBar grows with its rows and keeps the bottom inset under them', async () => {
    await show(320, 2);

    const bar = styleOf('tab-bar');

    expect(bar.paddingBottom).toBe(60);
    // A column with no height of its own is as high as its rows; wrapping was measured as one.
    expect([bar.height, bar.maxHeight, bar.flexDirection, bar.flexWrap]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});
