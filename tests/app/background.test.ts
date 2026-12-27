/** The background task (LLD §5.4), without the sync, which needs Notion. */
import { describe, expect, it, jest } from '@jest/globals';

import { BACKGROUND_TASK, runBackgroundTask, startBackgroundTask } from '../../src/app/background';
import { PUBLISH_WAIT_MS } from '../../src/app/withinLimit';

jest.mock('expo-background-task', () => ({
  BackgroundTaskResult: { Success: 1, Failed: 2 },
}));

const SUCCESS = 1;
const FAILED = 2;

function parts(runDaily: () => Promise<void> = async () => undefined) {
  const calls: string[] = [];
  const logged: [string, unknown][] = [];
  const container = {
    publisher: { publish: async () => void calls.push('publish') },
    backup: {
      runDaily: () => {
        calls.push('backup');
        return runDaily();
      },
    },
    logger: { log: (event: string, data?: unknown) => void logged.push([event, data]) },
  };
  return { calls, logged, open: async () => container };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function scheduler(register: () => Promise<void> = async () => undefined) {
  const defined = new Map<string, () => Promise<unknown>>();
  const registered: [string, object][] = [];
  return {
    defined,
    registered,
    tasks: {
      defineTask: (name: string, task: () => Promise<unknown>) => void defined.set(name, task),
    },
    background: {
      registerTaskAsync: (name: string, options: object) => {
        registered.push([name, options]);
        return register();
      },
    },
  };
}

describe('runBackgroundTask', () => {
  it('publishes before it backs up, so a slow folder delays no reminder', async () => {
    const { calls, open } = parts();

    await expect(runBackgroundTask(open)).resolves.toBe(SUCCESS);
    expect(calls).toEqual(['publish', 'backup']);
  });

  it('backs up although the publish never answers', async () => {
    jest.useFakeTimers();
    const { calls, open } = parts();
    const hung = async () => {
      const app = await open();
      return { ...app, publisher: { publish: () => new Promise<void>(() => undefined) } };
    };

    const result = runBackgroundTask(hung);
    await jest.advanceTimersByTimeAsync(PUBLISH_WAIT_MS);
    jest.useRealTimers();

    expect(calls).toEqual(['backup']);
    await expect(result).resolves.toBe(SUCCESS);
  });

  it('answers failed when the app cannot start', async () => {
    await expect(runBackgroundTask(() => Promise.reject(new Error('x')))).resolves.toBe(FAILED);
  });

  it('finishes at its limit when the backup never does', async () => {
    const { calls, open } = parts(() => new Promise(() => undefined));

    await expect(runBackgroundTask(open, 20)).resolves.toBe(FAILED);
    expect(calls).toEqual(['publish', 'backup']);
  });
});

describe('startBackgroundTask', () => {
  it('defines the task at once, and registers it for every 15 minutes', async () => {
    const { calls, open } = parts();
    const phone = scheduler();

    startBackgroundTask(open, phone.tasks, phone.background);
    expect([...phone.defined.keys()]).toEqual([BACKGROUND_TASK]);
    await settle();

    expect(phone.registered).toEqual([[BACKGROUND_TASK, { minimumInterval: 15 }]]);
    expect(calls).toEqual([]);
    await expect(phone.defined.get(BACKGROUND_TASK)?.()).resolves.toBe(SUCCESS);
    expect(calls).toEqual(['publish', 'backup']);
  });

  it('logs only the code of a registration that fails', async () => {
    const { logged, open } = parts();
    const failure = Object.assign(new Error('private words'), { code: 'ERR_FAKE' });
    const phone = scheduler(() => Promise.reject(failure));

    startBackgroundTask(open, phone.tasks, phone.background);
    await settle();

    expect(logged).toEqual([['background.register_failed', { code: 'ERR_FAKE' }]]);
  });

  it('does not fail when the app cannot start', async () => {
    const phone = scheduler();

    startBackgroundTask(() => Promise.reject(new Error('x')), phone.tasks, phone.background);
    await settle();

    expect(phone.registered).toEqual([]);
  });
});
