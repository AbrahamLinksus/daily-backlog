/** Puts the widget snapshot together (LLD §7). Pack art joins with the character packs. */
import type { Day } from '../domain/dates';
import type { Settings } from '../domain/settings';
import type { CharacterState, Task } from '../domain/task';
import { widgetDays, type WidgetSnapshot } from '../domain/widgetSnapshot';

const crewArt = (state: CharacterState) => ({ file: null, crew: state, mirror: false });

const CREW_ART: WidgetSnapshot['art'] = {
  nothing_done: crewArt('nothing_done'),
  started: crewArt('started'),
  over_halfway: crewArt('over_halfway'),
  nearly_there: crewArt('nearly_there'),
  all_done: crewArt('all_done'),
  given_up: crewArt('given_up'),
};

export function widgetSnapshot(
  tasks: Task[],
  s: Settings,
  today: Day,
  connected: boolean,
): WidgetSnapshot {
  return {
    version: 1,
    connected,
    hideNames: s.hideNamesOnWidget,
    gaveUpOn: s.gaveUpOn,
    art: CREW_ART,
    days: widgetDays(tasks, today, s.hideNamesOnWidget),
  };
}
