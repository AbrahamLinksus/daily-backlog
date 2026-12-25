import { describe, expect, it } from '@jest/globals';

import { characterView } from '../../src/domain/character';
import { clockOf, dayOf, type Now } from '../../src/domain/dates';
import { task } from '../adapters/sqlite/fixtures';

const THURSDAY = dayOf(2026, 12, 24);
const NOW: Now = { ms: 0, day: THURSDAY, time: clockOf(14, 10) };

/** `total` tasks of today without a time, the first `done` of them done. */
const today = (done: number, total: number) =>
  Array.from({ length: total }, (_, i) =>
    task({ id: String(i), day: THURSDAY, time: null, done: i < done, createdAt: i }),
  );

const timed = (title: string, hour: number, changes: Parameters<typeof task>[0] = {}) =>
  task({ id: title, title, day: THURSDAY, time: clockOf(hour, 0), ...changes });

describe('characterView states', () => {
  it.each([
    [0, 5, 'nothing_done', 'We have all day. Technically.', 'We have all day.'],
    [0, 1, 'nothing_done', 'We have all day. Technically.', 'We have all day.'],
    [1, 1, 'all_done', 'All clear. Enjoy your evening.', 'All clear.'],
    [1, 5, 'started', 'One down. I barely moved.', 'I barely moved.'],
    [2, 5, 'started', 'Two down. I barely moved.', 'I barely moved.'],
    [2, 4, 'over_halfway', 'Two done. Smooth work.', 'Smooth work.'],
    [3, 5, 'over_halfway', 'Three done. Smooth work.', 'Smooth work.'],
    [4, 5, 'nearly_there', "One to go. Don't stop now.", 'One to go.'],
    [1, 2, 'nearly_there', "One to go. Don't stop now.", 'One to go.'],
    [5, 5, 'all_done', 'All clear. Enjoy your evening.', 'All clear.'],
    [7, 7, 'all_done', 'All clear. Enjoy your evening.', 'All clear.'],
  ])('characterView with %i of %i done is %s', (done, total, state, line, shortLine) => {
    expect(characterView(today(done, total), false, NOW)).toEqual({
      state,
      line,
      shortLine,
      done,
      total,
    });
  });

  it('characterView with nothing planned names the day, over the end of a year', () => {
    const newYearsEve: Now = { ms: 0, day: dayOf(2026, 12, 31), time: clockOf(0, 0) };

    expect(characterView([], false, newYearsEve)).toEqual({
      state: 'nothing_done',
      line: 'Nothing planned for Thursday.',
      shortLine: 'We have all day.',
      done: 0,
      total: 0,
    });
  });
});

describe('characterView given up', () => {
  it('characterView when given up with one open says enough, over late and too many', () => {
    const list = [...today(5, 6), timed('Renew car insurance', 9)];
    const line = "That's enough for today.";

    expect(characterView(list, true, NOW)).toEqual({
      state: 'given_up',
      line,
      shortLine: line,
      done: 5,
      total: 7,
    });
  });

  it.each([
    [0, 5, 'given_up'],
    [5, 5, 'all_done'],
    [0, 0, 'nothing_done'],
  ])('characterView when given up with %i of %i done is %s', (done, total, state) => {
    expect(characterView(today(done, total), true, NOW).state).toBe(state);
  });
});

describe('characterView lines over the state', () => {
  it('characterView with late tasks names the first in rank order and keeps the face', () => {
    const list = [
      timed('Later today', 18),
      timed('Second', 9),
      timed('Renew car insurance', 11, { deadline: THURSDAY }),
      timed('Done already', 8, { done: true, deadline: THURSDAY }),
    ];
    const before = [...list];

    expect(characterView(list, false, NOW)).toMatchObject({
      state: 'started',
      line: '“Renew car insurance” is still waiting.',
      shortLine: 'I barely moved.',
    });
    expect(list).toEqual(before);
  });

  it('characterView with more than 5 today and one open says it is a lot', () => {
    expect(characterView(today(5, 6), false, NOW)).toMatchObject({
      state: 'nearly_there',
      line: "That's a lot for one day. Move something?",
      shortLine: 'One to go.',
    });
  });

  it('characterView with a late task and more than 5 today says the late one', () => {
    const list = [...today(0, 5), timed('Call the bank', 9)];

    expect(characterView(list, false, NOW).line).toBe('“Call the bank” is still waiting.');
  });
});
