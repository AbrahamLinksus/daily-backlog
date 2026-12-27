/** The entry file registers the headless task without drawing anything. */
import { expect, it, jest } from '@jest/globals';

const mockTasks = new Map<string, () => (data?: unknown) => Promise<void>>();
let mockPublished = 0;
let mockBackups = 0;
const mockSyncs: string[] = [];
const mockDefined: string[] = [];
const mockRegistered: string[] = [];

jest.mock('expo-task-manager', () => ({
  defineTask: (name: string) => void mockDefined.push(name),
}));
jest.mock('expo-background-task', () => ({
  registerTaskAsync: async (name: string) => void mockRegistered.push(name),
}));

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
    changes: { settled: async () => undefined },
    sync: { syncNow: async (reason: string) => void mockSyncs.push(reason) },
    bridge: { onActionsRecorded: () => () => undefined },
    backup: { runDaily: async () => void (mockBackups += 1) },
    logger: { log: () => undefined },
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

it('the entry file defines and registers the background task, and backs up', () => {
  expect(mockDefined).toEqual(['BacklogBackground']);
  expect(mockRegistered).toEqual(['BacklogBackground']);
  expect(mockBackups).toBe(1);
  expect(mockSyncs).toEqual(['open']);
});
