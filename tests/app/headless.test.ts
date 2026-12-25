import { expect, it } from '@jest/globals';

import { runDrainTask } from '../../src/app/headless';
import { startDrainTriggers } from '../../src/app/triggers';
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

it('startDrainTriggers publishes at start, on return and on a recorded tap', async () => {
  const { count, publisher } = counter();
  const bridge = new FakeNative();
  let change: (state: string) => void = () => undefined;
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  startDrainTriggers(async () => ({ publisher, bridge }), {
    addEventListener: (_type, listener) => (change = listener),
  });
  await settle();
  change('background');
  change('active');
  bridge.emit();
  await settle();

  expect(count.published).toBe(3);
});
