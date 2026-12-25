/** Where the owner is: a tab and the sheets above it (LLD §9.1). Pure. */
import type { Day } from '../../domain/dates';

export type Tab = 'today' | 'backlog' | 'week';

export type Sheet =
  | { k: 'add' }
  | { k: 'pick'; id: string; inReview?: boolean }
  | { k: 'task'; id: string }
  | { k: 'delete'; id: string; inReview?: boolean }
  | { k: 'review'; upTo: Day }
  | { k: 'plan' }
  | { k: 'settings' }
  | { k: 'characters' }
  | { k: 'deletePack'; id: string }
  | { k: 'connect' }
  | { k: 'reminderSetup' }
  | { k: 'restore' };

/** `key` names one opening of a sheet, so that a late call cannot close another one. */
export interface Entry {
  key: number;
  sheet: Sheet;
  /** Holds typed text that is not saved yet (`useUnsaved`). Links leave such a sheet alone. */
  unsaved?: boolean;
  /** A save is running (`useSaving`). Until it ends the owner cannot leave the sheet. */
  saving?: boolean;
}

export interface NavState {
  tab: Tab;
  /** The last is the one on top. */
  sheets: Entry[];
  nextKey: number;
  /** The key of the sheet on top while the owner is asked whether its text may go (D-59). */
  asking?: number | undefined;
}

export type NavAction =
  | { type: 'go'; tab: Tab }
  | { type: 'open'; sheet: Sheet }
  /** A link to a tab. Unlike `go` it never closes over unsaved text. */
  | { type: 'linkTab'; tab: Tab }
  | { type: 'unsaved'; key: number; unsaved: boolean }
  | { type: 'saving'; key: number; saving: boolean }
  /** Without a key: the sheet on top. A key that is gone does nothing. */
  | { type: 'replace'; sheet: Sheet; key?: number | undefined }
  | { type: 'close'; key?: number | undefined }
  /**
   * The owner wants out of a sheet: Close, back or a tap beside it. With unsaved text this asks
   * first, and while it asks it means Keep writing. `close` is for after a save and never asks.
   */
  | { type: 'leave'; key?: number | undefined }
  /** The answer Discard. */
  | { type: 'discard' }
  /** Android's back button. */
  | { type: 'back' }
  /** `taskIds` are the tasks there are. */
  | { type: 'prune'; taskIds: ReadonlySet<string> };

export const initialNav: NavState = { tab: 'today', sheets: [], nextKey: 1 };

const same = (a: Sheet, b: Sheet): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The task a sheet is about. A pack's sheet has an id too, but it is not a task's. */
const taskOf = (sheet: Sheet): string | null =>
  sheet.k === 'task' || sheet.k === 'pick' || sheet.k === 'delete' ? sheet.id : null;

const withSheets = (state: NavState, sheets: Entry[]): NavState =>
  sheets.length === state.sheets.length ? state : { ...state, sheets };

function go(state: NavState, tab: Tab): NavState {
  return state.tab === tab && state.sheets.length === 0 ? state : { ...state, tab, sheets: [] };
}

/** With unsaved text in a sheet, only the tab underneath changes. */
function linkTab(state: NavState, tab: Tab): NavState {
  if (!state.sheets.some((entry) => entry.unsaved)) return go(state, tab);
  return state.tab === tab ? state : { ...state, tab };
}

/**
 * The sheet already on top stays as it is. One of the same kind further down goes, with all above
 * it, so that no kind is open twice. A sheet with unsaved text never goes: the new one opens on top
 * of it, or it comes to the top itself if it is the one asked for.
 */
function open(state: NavState, sheet: Sheet): NavState {
  const top = state.sheets.at(-1);
  if (top && same(top.sheet, sheet)) return state;
  const held = state.sheets.find((entry) => entry.unsaved && same(entry.sheet, sheet));
  if (held) {
    return { ...state, sheets: [...state.sheets.filter((entry) => entry !== held), held] };
  }
  const at = state.sheets.findIndex((entry) => entry.sheet.k === sheet.k);
  const kept = state.sheets.filter((entry, i) => at < 0 || i < at || entry.unsaved);
  const next = { key: state.nextKey, sheet };
  return { ...state, sheets: [...kept, next], nextKey: state.nextKey + 1 };
}

type Flag = 'unsaved' | 'saving';

function setFlag(state: NavState, key: number, flag: Flag, on: boolean): NavState {
  const found = state.sheets.find((entry) => entry.key === key);
  if (!found || (found[flag] ?? false) === on) return state;
  const sheets = state.sheets.map((entry) => (entry === found ? { ...entry, [flag]: on } : entry));
  return { ...state, sheets };
}

function replace(state: NavState, sheet: Sheet, key = state.sheets.at(-1)?.key): NavState {
  if (!state.sheets.some((entry) => entry.key === key)) return state;
  const next = { key: state.nextKey, sheet };
  const sheets = state.sheets.map((entry) => (entry.key === key ? next : entry));
  return { ...state, sheets, nextKey: state.nextKey + 1 };
}

function close(state: NavState, key = state.sheets.at(-1)?.key): NavState {
  return withSheets(
    state,
    state.sheets.filter((entry) => entry.key !== key),
  );
}

function prune(state: NavState, taskIds: ReadonlySet<string>): NavState {
  return withSheets(
    state,
    state.sheets.filter(({ sheet }) => {
      const id = taskOf(sheet);
      return id === null || taskIds.has(id);
    }),
  );
}

function leave(state: NavState, key = state.sheets.at(-1)?.key): NavState {
  if (state.asking !== undefined) return { ...state, asking: undefined };
  const found = state.sheets.find((entry) => entry.key === key);
  // What is being saved cannot be discarded any more, and closing would hide a failure.
  if (found?.saving) return state;
  return found?.unsaved ? { ...state, asking: key } : close(state, key);
}

type Exit = Extract<NavAction, { type: 'leave' | 'discard' | 'back' }>;

const isExit = (action: NavAction): action is Exit =>
  action.type === 'leave' || action.type === 'discard' || action.type === 'back';

/** The ways out that are the owner's own. */
function exit(state: NavState, action: Exit): NavState {
  if (action.type === 'leave') return leave(state, action.key);
  if (action.type === 'back') {
    return state.sheets.length > 0 ? leave(state) : go(state, 'today');
  }
  return state.asking === undefined ? state : close(state, state.asking);
}

function move(state: NavState, action: Exclude<NavAction, Exit>): NavState {
  switch (action.type) {
    case 'go':
      return go(state, action.tab);
    case 'linkTab':
      return linkTab(state, action.tab);
    case 'open':
      return open(state, action.sheet);
    case 'unsaved':
      return setFlag(state, action.key, 'unsaved', action.unsaved);
    case 'saving':
      return setFlag(state, action.key, 'saving', action.saving);
    case 'replace':
      return replace(state, action.sheet, action.key);
    case 'close':
      return close(state, action.key);
    case 'prune':
      return prune(state, action.taskIds);
  }
}

/** The question stands only while its sheet is on top and still holds text. */
function settle(state: NavState): NavState {
  const top = state.sheets.at(-1);
  if (state.asking === undefined || (top?.key === state.asking && top.unsaved)) return state;
  return { ...state, asking: undefined };
}

export function navReducer(state: NavState, action: NavAction): NavState {
  return settle(isExit(action) ? exit(state, action) : move(state, action));
}
