/** The entry file registers the headless task without drawing anything. */
import { expect, it, jest } from '@jest/globals';

const mockTasks = new Map<string, () => (data?: unknown) => Promise<void>>();
let mockPublished = 0;

jest.mock('react-native', () => ({
  AppRegistry: {
    registerHeadlessTask: (name: string, provider: () => () => Promise<void>) =>
      mockTasks.set(name, provider),
  },
  AppState: { addEventListener: () => undefined },
}));
jest.mock('expo', () => ({ registerRootComponent: () => undefined }));
jest.mock('../../App', () => () => null);
jest.mock('../../src/app/container', () => ({
  getContainer: async () => ({
    publisher: { publish: async () => void (mockPublished += 1) },
    bridge: { onActionsRecorded: () => () => undefined },
  }),
}));

it('BacklogDrain publishes when Kotlin starts it', async () => {
  jest.requireActual('../../index');
  await new Promise((resolve) => setTimeout(resolve, 0));
  const atStart = mockPublished;

  await mockTasks.get('BacklogDrain')?.()({});

  expect(atStart).toBe(1);
  expect(mockPublished).toBe(2);
});
