/** "Call it a day" and "Keep going after all" answer by the Reminders switch. */
import { expect, it, jest } from '@jest/globals';

import { servicesFixture } from './setup';

const services = servicesFixture();

it.each([
  [true, "Today's reminders are off. See you at the evening review.", 'Reminders are back on'],
  [false, 'Done for today. Reminders are off.', "You're back on. Reminders are off."],
])('with the switch %s both actions answer to match', async (on, calledOff, keptGoing) => {
  const s = await services();
  await s.store.mutate((tx) => tx.setSetting('remindersOn', on));

  expect((await s.actions.callItADay()).message).toBe(calledOff);
  expect(await s.store.setting('gaveUpOn')).toBe('2026-12-24');
  expect((await s.actions.keepGoing()).message).toBe(keptGoing);
  expect(await s.store.setting('gaveUpOn')).toBeNull();
});

it('a switch that cannot be read leaves the action saved, with the usual words', async () => {
  const s = await services();
  await s.store.mutate((tx) => tx.setSetting('remindersOn', false));
  const read = s.store.setting.bind(s.store);
  jest
    .spyOn(s.store, 'setting')
    .mockImplementation((key) =>
      key === 'remindersOn' ? Promise.reject(new Error('unreadable')) : read(key),
    );

  const outcome = await s.actions.callItADay();

  expect(outcome.message).toBe("Today's reminders are off. See you at the evening review.");
  expect(await s.store.setting('gaveUpOn')).toBe('2026-12-24');
});
