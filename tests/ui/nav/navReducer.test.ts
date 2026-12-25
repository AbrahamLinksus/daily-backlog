import { describe, expect, it } from '@jest/globals';

import {
  initialNav,
  navReducer,
  type NavAction,
  type NavState,
  type Sheet,
} from '../../../src/ui/nav/navReducer';

const after = (...actions: NavAction[]): NavState => actions.reduce(navReducer, initialNav);
const open = (sheet: Sheet): NavAction => ({ type: 'open', sheet });
const kinds = (state: NavState) => state.sheets.map((entry) => entry.sheet.k);
const add = open({ k: 'add' });
const settings = open({ k: 'settings' });

describe('navReducer', () => {
  it('navReducer on a sheet already on top changes nothing', () => {
    const once = after(add);

    expect(navReducer(once, add)).toBe(once);
  });

  it('navReducer on a kind that is open further down moves it to the top, once', () => {
    const state = after(add, settings, open({ k: 'characters' }), settings);

    expect(kinds(state)).toEqual(['add', 'settings']);
  });

  it('navReducer go closes every sheet', () => {
    const state = after(add, settings, { type: 'go', tab: 'week' });

    expect([state.tab, kinds(state)]).toEqual(['week', []]);
  });

  it('navReducer go to the tab on screen changes nothing', () => {
    expect(navReducer(initialNav, { type: 'go', tab: 'today' })).toBe(initialNav);
  });
});

describe('navReducer closing', () => {
  it('navReducer back closes the top sheet, then goes to Today, then changes nothing', () => {
    const start = after({ type: 'go', tab: 'backlog' }, add, settings);
    const one = navReducer(start, { type: 'back' });
    const two = navReducer(one, { type: 'back' });
    const three = navReducer(two, { type: 'back' });

    expect(kinds(one)).toEqual(['add']);
    expect([two.tab, kinds(two)]).toEqual(['backlog', []]);
    expect(three.tab).toBe('today');
    expect(navReducer(three, { type: 'back' })).toBe(three);
  });

  it('navReducer closing a sheet by its key twice closes only that one', () => {
    const state = after(add, settings);
    const close: NavAction = { type: 'close', key: state.sheets[1]?.key };

    const once = navReducer(state, close);

    expect(kinds(once)).toEqual(['add']);
    expect(navReducer(once, close)).toBe(once);
  });
});

describe('navReducer on one sheet', () => {
  it('navReducer replace swaps one sheet, and does nothing for one that is gone', () => {
    const state = after(add, settings);

    const swapped = navReducer(state, { type: 'replace', sheet: { k: 'plan' } });
    const late = navReducer(swapped, {
      type: 'replace',
      sheet: { k: 'restore' },
      key: state.sheets[1]?.key,
    });

    expect(kinds(swapped)).toEqual(['add', 'plan']);
    expect(late).toBe(swapped);
    expect(navReducer(initialNav, { type: 'replace', sheet: { k: 'plan' } })).toBe(initialNav);
  });

  it('navReducer prune closes the sheets of tasks that are gone, and no others', () => {
    const state = after(
      open({ k: 'task', id: 'gone' }),
      open({ k: 'deletePack', id: 'pack' }),
      open({ k: 'pick', id: 'here' }),
    );

    const pruned = navReducer(state, { type: 'prune', taskIds: new Set(['here']) });

    expect(kinds(pruned)).toEqual(['deletePack', 'pick']);
    expect(navReducer(pruned, { type: 'prune', taskIds: new Set(['here']) })).toBe(pruned);
  });
});

const typed = (state: NavState, k: Sheet['k'], unsaved = true): NavState => {
  const key = state.sheets.find((entry) => entry.sheet.k === k)?.key ?? 0;
  return navReducer(state, { type: 'unsaved', key, unsaved });
};
const toBacklog: NavAction = { type: 'linkTab', tab: 'backlog' };

describe('navReducer and links', () => {
  it('navReducer on a link to a tab closes sheets without unsaved text', () => {
    const state = after(add, settings, toBacklog);

    expect([state.tab, kinds(state)]).toEqual(['backlog', []]);
  });

  it('navReducer on a link to a tab keeps every sheet while one has unsaved text', () => {
    const start = typed(after(add, settings), 'add');

    const state = navReducer(start, toBacklog);

    expect([state.tab, kinds(state)]).toEqual(['backlog', ['add', 'settings']]);
    expect(navReducer(state, toBacklog)).toBe(state);
  });

  it('navReducer closes them again once the text is saved', () => {
    const state = navReducer(typed(typed(after(add), 'add'), 'add', false), toBacklog);

    expect(kinds(state)).toEqual([]);
  });

  it('navReducer go from the app still closes a sheet with unsaved text', () => {
    const state = navReducer(typed(after(add), 'add'), { type: 'go', tab: 'week' });

    expect(kinds(state)).toEqual([]);
  });
});

describe('navReducer opening over unsaved text', () => {
  const review = (upTo: string) => open({ k: 'review', upTo: upTo as never });
  const task = open({ k: 'task', id: 'a' });

  it('navReducer does not cut away an unsaved sheet above one of the same kind', () => {
    const start = typed(after(review('2026-12-23'), task), 'task');

    const state = navReducer(start, review('2026-12-24'));

    expect(kinds(state)).toEqual(['task', 'review']);
    expect(state.sheets[0]).toBe(start.sheets[1]);
  });

  it('navReducer opens a second of a kind rather than drop an unsaved one', () => {
    const start = typed(after(task), 'task');

    const state = navReducer(start, open({ k: 'task', id: 'b' }));

    expect(kinds(state)).toEqual(['task', 'task']);
  });

  it('navReducer brings an unsaved sheet that is asked for to the top, as it is', () => {
    const start = typed(after(open({ k: 'connect' }), settings), 'connect');

    const state = navReducer(start, open({ k: 'connect' }));

    expect(kinds(state)).toEqual(['settings', 'connect']);
    expect(state.sheets[1]).toBe(start.sheets[0]);
  });

  it('navReducer ignores news of a sheet that is gone', () => {
    const state = after(add);

    expect(navReducer(state, { type: 'unsaved', key: 99, unsaved: true })).toBe(state);
  });
});

describe('navReducer leaving', () => {
  const leave: NavAction = { type: 'leave' };
  const typed = () => after(add, { type: 'unsaved', key: 1, unsaved: true });

  it('navReducer leave closes a sheet without unsaved text', () => {
    expect(kinds(after(add, leave))).toEqual([]);
  });

  it('navReducer leave asks first, and a second leave keeps writing', () => {
    const asked = navReducer(typed(), leave);
    const kept = navReducer(asked, leave);

    expect([asked.asking, kinds(asked)]).toEqual([1, ['add']]);
    expect([kept.asking, kinds(kept)]).toEqual([undefined, ['add']]);
  });

  it('navReducer discard closes the sheet asked about, and nothing without a question', () => {
    const asked = navReducer(typed(), { type: 'back' });
    const gone = navReducer(asked, { type: 'discard' });

    expect([gone.asking, kinds(gone)]).toEqual([undefined, []]);
    expect(navReducer(typed(), { type: 'discard' }).sheets).toHaveLength(1);
  });

  it('navReducer drops the question once the text is saved', () => {
    const saved = navReducer(navReducer(typed(), leave), {
      type: 'unsaved',
      key: 1,
      unsaved: false,
    });

    expect([saved.asking, kinds(saved)]).toEqual([undefined, ['add']]);
  });

  it('navReducer close after a save never asks', () => {
    const closed = navReducer(typed(), { type: 'close' });

    expect([closed.asking, kinds(closed)]).toEqual([undefined, []]);
  });
});

describe('navReducer while a sheet saves', () => {
  it('navReducer leave does nothing, and close after the save still closes', () => {
    const saving = after(add, { type: 'saving', key: 1, saving: true });

    const left = navReducer(navReducer(saving, { type: 'leave' }), { type: 'back' });

    expect(left).toBe(saving);
    expect(kinds(navReducer(left, { type: 'close' }))).toEqual([]);
  });
});
