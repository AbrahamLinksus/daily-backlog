import { expect, it, jest } from '@jest/globals';

import { runDrainTask } from '../../src/app/headless';
import { startDrainTriggers } from '../../src/app/triggers';
import { PUBLISH_WAIT_MS } from '../../src/app/withinLimit';
import { FakeNative } from '../fakes/fakeNative';

const counter = () => {
  const count = { published: 0 };
  const publisher = { publish: async () => void (count.published += 1) };
  return { count, publisher, changes: { settled: async () => undefined } };
};

it('runDrainTask publishes, which drains first', async () => {
  const { count, publisher, changes } = counter();

  await runDrainTask(async () => ({ publisher, changes }));

  expect(count.published).toBe(1);
});

it('runDrainTask stays until the sync that a tap asked for is over', async () => {
  const { publisher } = counter();
  let finish: () => void = () => undefined;
  const changes = { settled: () => new Promise<void>((resolve) => (finish = resolve)) };
  let ended = false;

  void runDrainTask(async () => ({ publisher, changes })).then(() => (ended = true));
  await settle();
  const before = ended;
  finish();
  await settle();

  expect([before, ended]).toEqual([false, true]);
});

it('runDrainTask after a failed start still finishes', async () => {
  await expect(runDrainTask(() => Promise.reject(new Error('no store')))).resolves.toBeUndefined();
});

it('runDrainTask with work that hangs finishes at the limit', async () => {
  await expect(runDrainTask(() => new Promise(() => undefined), 5)).resolves.toBeUndefined();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

interface Given {
  runDaily?: () => Promise<void>;
  publish?: () => Promise<void>;
  sync?: () => Promise<unknown>;
  state?: string;
}

function triggers({ runDaily = async () => undefined, publish, sync, state }: Given = {}) {
  const { count, publisher } = counter();
  const logged: string[] = [];
  const calls: string[] = [];
  const bridge = new FakeNative();
  let change: (state: string) => void = () => undefined;
  const parts = {
    publisher: {
      publish: async () => {
        calls.push('publish');
        await (publish ?? publisher.publish)();
      },
    },
    bridge,
    logger: { log: (event: string) => void logged.push(event) },
    sync: {
      syncNow: async (reason: string) => {
        calls.push(`sync ${reason}`);
        await sync?.();
        return { kind: 'not_connected' as const };
      },
    },
    backup: {
      runDaily: () => {
        calls.push('backup');
        return runDaily();
      },
    },
  };
  startDrainTriggers(async () => parts, {
    currentState: state,
    addEventListener: (_type, listener) => (change = listener),
  });
  return { count, calls, logged, bridge, change: (state: string) => change(state) };
}

it('startDrainTriggers publishes at start, on return and on a recorded tap', async () => {
  const app = triggers();

  await settle();
  app.change('background');
  app.change('active');
  app.bridge.emit();
  await settle();

  expect(app.count.published).toBe(3);
});

it('startDrainTriggers syncs and backs up at start and on return, not on a tap', async () => {
  const app = triggers();

  await settle();
  app.change('active');
  await settle();
  app.bridge.emit();
  await settle();

  const opened = ['publish', 'sync open', 'backup'];
  expect(app.calls).toEqual([...opened, ...opened, 'publish']);
});

it('startDrainTriggers does not count a start in the background as opening', async () => {
  const app = triggers({ state: 'background' });

  await settle();
  const before = [...app.calls];
  app.change('active');
  await settle();

  expect(before).toEqual(['publish', 'backup']);
  expect(app.calls).toContain('sync open');
});

it.each([
  ['never ends', () => new Promise(() => undefined), []],
  ['fails', () => Promise.reject(new Error('x')), ['sync.failed']],
])('startDrainTriggers with a sync that %s still backs up', async (_name, sync, logged) => {
  const app = triggers({ sync });

  await settle();

  expect(app.calls).toEqual(['publish', 'sync open', 'backup']);
  expect(app.logged).toEqual(logged);
});

it('startDrainTriggers with a backup that never ends still publishes on every trigger', async () => {
  const app = triggers({ runDaily: () => new Promise(() => undefined) });

  await settle();
  app.change('active');
  app.bridge.emit();
  await settle();

  expect(app.count.published).toBe(3);
});

it('startDrainTriggers waits for the publish before it backs up, but not for ever', async () => {
  jest.useFakeTimers();
  const app = triggers({ publish: () => new Promise(() => undefined) });

  await jest.advanceTimersByTimeAsync(PUBLISH_WAIT_MS - 1);
  const before = [...app.calls];
  await jest.advanceTimersByTimeAsync(1);
  jest.useRealTimers();

  expect(before).toEqual(['publish']);
  expect(app.calls).toEqual(['publish', 'sync open', 'backup']);
});
