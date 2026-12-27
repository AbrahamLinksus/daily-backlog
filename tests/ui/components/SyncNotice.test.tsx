import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { SyncNotice } from '../../../src/ui/components/SyncNotice';
import { SheetOnTop } from '../../../src/ui/sheets/SheetContext';
import { styleOf, wait } from './support';

let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

const QUESTION = 'Notion returned no tasks. Remove the 16 on this phone?';
const onKeep = jest.fn<() => void>();
const onRemove = jest.fn<() => void>();

async function draw(busy = false) {
  await render(
    <SheetOnTop.Provider value>
      <SyncNotice busy={busy} message={QUESTION} onKeep={onKeep} onRemove={onRemove} />
    </SheetOnTop.Provider>,
  );
}

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));

beforeEach(() => {
  jest.useFakeTimers();
  mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
  onKeep.mockClear();
  onRemove.mockClear();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('SyncNotice', () => {
  it('SyncNotice shows the question with Keep before Remove', async () => {
    await draw();

    expect(screen.getByText(QUESTION)).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.props.testID)).toEqual([
      'sync-keep',
      'sync-remove',
    ]);
    expect(screen.getByText('Keep')).toBeTruthy();
    expect(screen.getByText('Remove')).toBeTruthy();
  });

  it('SyncNotice gives Remove the danger colour, as the delete questions do', async () => {
    await draw();

    expect(styleOf('sync-remove-face').backgroundColor).toBe('#FF6B6B');
  });

  it.each([
    [390, 1, 'row'],
    [320, 1, 'column'],
    [390, 2, 'column'],
  ])('SyncNotice at %i wide and text %f stacks as a %s', async (width, fontScale, direction) => {
    mockWindow = { width, height: 700, scale: 2, fontScale };

    await draw();

    // A view without a direction stacks.
    expect(styleOf('sync-answers').flexDirection ?? 'column').toBe(direction);
  });
});

describe('SyncNotice taps', () => {
  it('SyncNotice passes on each answer', async () => {
    await draw();
    await wait(500);

    await press('sync-keep');
    await press('sync-remove');

    expect(onKeep).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('SyncNotice takes no tap just after it appears under the finger', async () => {
    await draw();

    await press('sync-remove');
    await press('sync-keep');

    expect(onRemove).not.toHaveBeenCalled();
    expect(onKeep).not.toHaveBeenCalled();
  });

  it('SyncNotice takes no tap while an answer is under way', async () => {
    await draw(true);
    await wait(500);

    await press('sync-remove');

    expect(onRemove).not.toHaveBeenCalled();
    expect(screen.getByTestId('sync-keep')).toBeDisabled();
    expect(screen.getByTestId('sync-remove')).toBeDisabled();
  });
});
