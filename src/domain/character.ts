/** Character art and sound references (LLD §8.1). */
import type { Day } from './dates';
import type { CharacterState } from './task';
import { characterLines } from './text';

/** The Crew has one drawing and one tone per state: `crew_<name>`. */
export type CrewName = CharacterState;

export type Sound = { kind: 'crew'; name: CrewName } | { kind: 'file'; path: string; hash: string };

export type SoundProblem = 'not_audio' | 'too_large' | 'too_long' | 'pack_full';

/** The character's face with `done` of `total` tasks of `day` done, when not given up (§1.5). */
export function faceFor(
  done: number,
  total: number,
  day: Day,
): { state: CharacterState; line: string; shortLine: string } {
  const state = stateFor(done, total);
  if (total === 0) {
    const shortLine = characterLines.nothing_done.shortLine;
    return { state, line: characterLines.nothingPlanned(day), shortLine };
  }
  const words = characterLines[state];
  return { state, ...(typeof words === 'function' ? words(done) : words) };
}

function stateFor(done: number, total: number): Exclude<CharacterState, 'given_up'> {
  if (done === 0 || total === 0) return 'nothing_done';
  if (done >= total) return 'all_done';
  if (total - done === 1) return 'nearly_there';
  return done / total >= 0.5 ? 'over_halfway' : 'started';
}
