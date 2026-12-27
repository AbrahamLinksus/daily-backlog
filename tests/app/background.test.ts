/** The background task (LLD §5.4): publish, sync, publish, backup. */
import { describe, expect, it, jest } from '@jest/globals';

import {
  BACKGROUND_LIMIT_MS,
  BACKGROUND_TASK,
  runBackgroundTask,
  startBackgroundTask,
  SYNC_LIMIT_MS,
} from '../../src/app/background';
import { PUBLISH_WAIT_MS } from '../../src/app/withinLimit';

jest.mock('expo-background-task', () => ({
  BackgroundTaskResult: { Success: 1, Failed: 2 },
}));

const SUCCESS = 1;
const FAILED = 2;

function parts(
  runDaily: () => Promise<void> = async () => undefined,
  syncing: () => Promise<unknown> = async () => undefined,
) {
  const calls: string[] = [];
  const logged: [string, unknown][] = [];
  const container = {
    publisher: { publish: async () => void calls.push('publish') },
    sync: {
      syncNow: async (reason: string) => {
        calls.push(`sync ${reason}`);
        await syncing();
        return { kind: 'not_connected' as const };
      },
    },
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

/** What a run does when nothing is in its way. */
const ALL = ['publish', 'sync background', 'publish', 'backup'];

describe('runBackgroundTask', () => {
  it('publishes, syncs, publishes and then backs up', async () => {
    const { calls, open } = parts();

    await expect(runBackgroundTask(open)).resolves.toBe(SUCCESS);
    expect(calls).toEqual(ALL);
  });
});

describe('the limits of the steps', () => {
  it('gives a sync that never ends its limit, then publishes and backs up', async () => {
    jest.useFakeTimers();
    const { calls, open } = parts(undefined, () => new Promise(() => undefined));

    const result = runBackgroundTask(open);
    await jest.advanceTimersByTimeAsync(SYNC_LIMIT_MS - 1);
    const before = [...calls];
    await jest.advanceTimersByTimeAsync(1);
    jest.useRealTimers();

    expect(before).toEqual(['publish', 'sync background']);
    await expect(result).resolves.toBe(SUCCESS);
    expect(calls).toEqual(ALL);
  });

  it('backs up although the sync fails, and logs only the code', async () => {
    const failure = Object.assign(new Error('private words'), { code: 'ERR_FAKE' });
    const { calls, logged, open } = parts(undefined, () => Promise.reject(failure));

    await expect(runBackgroundTask(open)).resolves.toBe(SUCCESS);
    expect(calls).toEqual(ALL);
    expect(logged).toEqual([['sync.failed', { code: 'ERR_FAKE' }]]);
  });
});

describe('the limit of the backup', () => {
  it('leaves the backup all that is left of the run', async () => {
    jest.useFakeTimers();
    let finish: () => void = () => undefined;
    const { open } = parts(() => new Promise((resolve) => (finish = resolve)));
    let answer: unknown = null;

    void runBackgroundTask(open).then((result) => (answer = result));
    await jest.advanceTimersByTimeAsync(BACKGROUND_LIMIT_MS - 1);
    const before = answer;
    finish();
    await jest.advanceTimersByTimeAsync(0);
    jest.useRealTimers();

    expect([before, answer]).toEqual([null, SUCCESS]);
    // Even with both publishes and the sync at their limits.
    expect(BACKGROUND_LIMIT_MS - 2 * PUBLISH_WAIT_MS - SYNC_LIMIT_MS).toBeGreaterThan(60_000);
  });
});

describe('runBackgroundTask when something else hangs or fails', () => {
  it('backs up although the publish never answers', async () => {
    jest.useFakeTimers();
    const { calls, open } = parts();
    const hung = async () => {
      const app = await open();
      return { ...app, publisher: { publish: () => new Promise<void>(() => undefined) } };
    };

    const result = runBackgroundTask(hung);
    await jest.advanceTimersByTimeAsync(2 * PUBLISH_WAIT_MS);
    jest.useRealTimers();

    expect(calls).toEqual(['sync background', 'backup']);
    await expect(result).resolves.toBe(SUCCESS);
  });
});

describe('runBackgroundTask that cannot finish', () => {
  it('answers failed when the app cannot start', async () => {
    await expect(runBackgroundTask(() => Promise.reject(new Error('x')))).resolves.toBe(FAILED);
  });

  it('finishes at its limit when the backup never does', async () => {
    const { calls, open } = parts(() => new Promise(() => undefined));

    await expect(runBackgroundTask(open, 20)).resolves.toBe(FAILED);
    expect(calls).toEqual(ALL);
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
    expect(calls).toEqual(['publish', 'sync background', 'publish', 'backup']);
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
