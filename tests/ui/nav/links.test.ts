import { describe, expect, it } from '@jest/globals';

import { dayOf } from '../../../src/domain/dates';
import { linkAction, linkedTaskId } from '../../../src/ui/nav/links';

const TODAY = dayOf(2026, 12, 24);
const review = (upTo: string) => ({ type: 'open', sheet: { k: 'review', upTo } });

describe('linkAction', () => {
  it.each([
    ['dailybacklog://today', { type: 'linkTab', tab: 'today' }],
    ['dailybacklog://backlog', { type: 'linkTab', tab: 'backlog' }],
    ['dailybacklog://backlog/', { type: 'linkTab', tab: 'backlog' }],
    ['dailybacklog://today?task=abc', { type: 'linkTab', tab: 'today' }],
    ['dailybacklog://setup', { type: 'open', sheet: { k: 'connect' } }],
    ['dailybacklog://review?day=2026-12-23', review('2026-12-23')],
    ['dailybacklog://review?day=2026-12-24', review('2026-12-24')],
    // A later day, a day that does not exist and no day all mean today.
    ['dailybacklog://review?day=2026-12-25', review('2026-12-24')],
    ['dailybacklog://review?day=2026-02-30', review('2026-12-24')],
    ['dailybacklog://review', review('2026-12-24')],
  ])('linkAction for %s opens its place', (url, action) => {
    expect(linkAction(url, TODAY)).toEqual(action);
  });

  it.each(['dailybacklog://', 'dailybacklog://todayx', 'https://today', 'exp://127.0.0.1:8081'])(
    'linkAction for %s does nothing',
    (url) => {
      expect(linkAction(url, TODAY)).toBeNull();
    },
  );
});

describe('linkedTaskId', () => {
  it.each([
    ['dailybacklog://today?task=abc', 'abc'],
    ['dailybacklog://today?task=a%20b', 'a b'],
    ['dailybacklog://today', null],
    ['dailybacklog://today?task=', null],
    ['dailybacklog://today?task=%E0%A4%A', null],
    ['dailybacklog://backlog?task=abc', null],
  ])('linkedTaskId for %s is %s', (url, id) => {
    expect(linkedTaskId(url)).toBe(id);
  });
});
