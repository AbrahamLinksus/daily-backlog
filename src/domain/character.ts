/** The character's state and lines (LLD §1.5), and its art and sound references (LLD §8.1). */
import type { Day, Now } from './dates';
import { DAY_LIMIT, isLate } from './day';
import { compareRank } from './rank';
import type { CharacterState, CharacterView, Task } from './task';
import { characterLines, lateLine } from './text';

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

/** `today` is every task planned on `now.day`, done ones included. */
export function characterView(today: Task[], gaveUp: boolean, now: Now): CharacterView {
  const total = today.length;
  const done = today.filter((t) => t.done).length;
  if (gaveUp && done < total) {
    return { state: 'given_up', ...characterLines.given_up, done, total };
  }
  const face = faceFor(done, total, now.day);
  return { ...face, line: warningLine(today, now) ?? face.line, done, total };
}

/** What is said instead of the state's line: a late task first, then a day with too much. */
function warningLine(today: Task[], now: Now): string | null {
  const [late] = today.filter((t) => isLate(t, now)).sort(compareRank);
  if (late !== undefined) return lateLine(late.title);
  const tooMany = today.length > DAY_LIMIT && today.some((t) => !t.done);
  return tooMany ? characterLines.tooMany : null;
}

function stateFor(done: number, total: number): Exclude<CharacterState, 'given_up'> {
  if (done === 0 || total === 0) return 'nothing_done';
  if (done >= total) return 'all_done';
  if (total - done === 1) return 'nearly_there';
  return done / total >= 0.5 ? 'over_halfway' : 'started';
}
