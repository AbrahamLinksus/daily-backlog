import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { useLayout } from '../../../src/ui/hooks/useLayout';
import { sideGap } from '../../../src/ui/today/scrollEffect';

let mockWindow = { width: 844, height: 390, scale: 2, fontScale: 1 };
let mockInsets = { top: 24, right: 48, bottom: 0, left: 0 };

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => mockInsets }));

function Probe() {
  return <Text testID="layout">{JSON.stringify(useLayout())}</Text>;
}

async function layout(width: number, left: number, right: number) {
  mockWindow = { ...mockWindow, width };
  mockInsets = { ...mockInsets, left, right };
  await render(<Probe />);
  return JSON.parse(screen.getByTestId('layout').props.children as string) as object;
}

describe('useLayout', () => {
  it.each([
    [844, 0, 48],
    [844, 48, 0],
  ])(
    'useLayout %i wide with %i and %i at the sides centres lists in what is left, as Today does',
    async (width, left, right) => {
      expect(await layout(width, left, right)).toMatchObject({
        gutter: sideGap(width - left - right, false),
      });
    },
  );

  it('useLayout takes the columns from the window, whatever stands at its sides', async () => {
    expect(await layout(1200, 0, 48)).toMatchObject({ wide: true });
  });
});
