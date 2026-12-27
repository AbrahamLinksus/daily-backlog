/** The mark on a task added in chat (SPEC US-02). */
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { screen } from '@testing-library/react-native';

import { dayOf } from '../../../src/domain/dates';
import { fakePhone } from '../fakes/phone';
import { backlogTask, real } from './backlogSupport';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('../reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

beforeEach(() => {
  jest.useFakeTimers();
  fakePhone();
});
afterEach(() => {
  jest.useRealTimers();
});

it('BacklogScreen marks only chat tasks without a day as added from chat', async () => {
  await real(
    backlogTask(1, { source: 'Chat' }),
    backlogTask(2, { source: 'App' }),
    backlogTask(3, { source: 'Notion' }),
    backlogTask(4, { source: 'Chat', day: dayOf(2026, 12, 25) }),
  );

  expect(screen.getAllByText(/Added from chat/)).toHaveLength(1);
  expect(screen.getByLabelText('Task 1, Added from chat')).toBeTruthy();
});
