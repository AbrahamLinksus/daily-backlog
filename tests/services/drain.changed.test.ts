/** The drain says when a tap changed a task, so that the change can be sent. */
import { expect, it } from '@jest/globals';

import { ActionDrain } from '../../src/services/drain';
import { action } from '../fakes/fakeNative';
import { servicesFixture } from './setup';

const services = servicesFixture();

async function drainOf() {
  const s = await services();
  await s.seed();
  const told = { count: 0 };
  const { store, native: bridge, logger, clock } = s;
  const onChanged = () => void (told.count += 1);
  const drain = new ActionDrain({ store, bridge, logger, clock, onChanged });
  return { s, drain, told };
}

it('tells once for a drain that changed something, and not for the same tap again', async () => {
  const { s, drain, told } = await drainOf();
  s.native.pending = [action()];

  await drain.drain();
  await drain.drain();

  expect(told.count).toBe(1);
});

it('does not tell for no tap, or for a tap that changes nothing', async () => {
  const { s, drain, told } = await drainOf();

  await drain.drain();
  s.native.pending = [action({ kind: 'reopen' })];
  await drain.drain();

  expect(told.count).toBe(0);
});
