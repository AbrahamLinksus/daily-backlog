/** Puts the widget snapshot together (LLD §7). */
import type { Day } from '../domain/dates';
import type { Settings } from '../domain/settings';
import type { CharacterState, Task } from '../domain/task';
import { widgetDays, type WidgetSnapshot } from '../domain/widgetSnapshot';

/** The chosen pack's still picture of a state, or null for The Crew's. */
type StillOf = (state: CharacterState) => { file: string; mirror: boolean } | null;

function artOfStates(stillOf: StillOf): WidgetSnapshot['art'] {
  const art = (state: CharacterState) => {
    const still = stillOf(state);
    return { file: still?.file ?? null, crew: state, mirror: still?.mirror ?? false };
  };
  return {
    nothing_done: art('nothing_done'),
    started: art('started'),
    over_halfway: art('over_halfway'),
    nearly_there: art('nearly_there'),
    all_done: art('all_done'),
    given_up: art('given_up'),
  };
}

export function widgetSnapshot(
  tasks: Task[],
  s: Settings,
  today: Day,
  connected: boolean,
  stillOf: StillOf,
): WidgetSnapshot {
  return {
    version: 1,
    connected,
    hideNames: s.hideNamesOnWidget,
    gaveUpOn: s.gaveUpOn,
    art: artOfStates(stillOf),
    days: widgetDays(tasks, today, s.hideNamesOnWidget),
  };
}
