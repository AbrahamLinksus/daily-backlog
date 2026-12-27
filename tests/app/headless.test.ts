import { expect, it, jest } from '@jest/globals';

import { runDrainTask } from '../../src/app/headless';
import { startDrainTriggers } from '../../src/app/triggers';
import { PUBLISH_WAIT_MS } from '../../src/app/withinLimit';
import { FakeNative } from '../fakes/fakeNative';

const counter = () => {
  const count = { published: 0 };
  return { count, publisher: { publish: async () => void (count.published += 1) } };
};

it('runDrainTask publishes, which drains first', async () => {
  const { count, publisher } = counter();

  await runDrainTask(async () => ({ publisher }));

  expect(count.published).toBe(1);
});

it('runDrainTask after a failed start still finishes', async () => {
  await expect(runDrainTask(() => Promise.reject(new Error('no store')))).resolves.toBeUndefined();
});

it('runDrainTask with work that hangs finishes at the limit', async () => {
  await expect(runDrainTask(() => new Promise(() => undefined), 5)).resolves.toBeUndefined();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function triggers(runDaily: () => Promise<void>, publish?: () => Promise<void>) {
  const { count, publisher } = counter();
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
    backup: {
      runDaily: () => {
        calls.push('backup');
        return runDaily();
      },
    },
  };
  startDrainTriggers(async () => parts, {
    addEventListener: (_type, listener) => (change = listener),
  });
  return { count, calls, bridge, change: (state: string) => change(state) };
}

it('startDrainTriggers publishes at start, on return and on a recorded tap', async () => {
  const app = triggers(async () => undefined);

  await settle();
  app.change('background');
  app.change('active');
  app.bridge.emit();
  await settle();

  expect(app.count.published).toBe(3);
});

it('startDrainTriggers backs up at start and on return, after the publish, not on a tap', async () => {
  const app = triggers(async () => undefined);

  await settle();
  app.change('active');
  await settle();
  app.bridge.emit();
  await settle();

  expect(app.calls).toEqual(['publish', 'backup', 'publish', 'backup', 'publish']);
});

it('startDrainTriggers with a backup that never ends still publishes on every trigger', async () => {
  const app = triggers(() => new Promise(() => undefined));

  await settle();
  app.change('active');
  app.bridge.emit();
  await settle();

  expect(app.count.published).toBe(3);
});

it('startDrainTriggers waits for the publish before it backs up, but not for ever', async () => {
  jest.useFakeTimers();
  const app = triggers(
    async () => undefined,
    () => new Promise(() => undefined),
  );

  await jest.advanceTimersByTimeAsync(PUBLISH_WAIT_MS - 1);
  const before = [...app.calls];
  await jest.advanceTimersByTimeAsync(1);
  jest.useRealTimers();

  expect(before).toEqual(['publish']);
  expect(app.calls).toEqual(['publish', 'backup']);
});
