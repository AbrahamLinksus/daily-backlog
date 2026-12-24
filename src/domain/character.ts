/** Character art and sound references (LLD §8.1). */
import type { CharacterState } from './task';

/** The Crew has one drawing and one tone per state: `crew_<name>`. */
export type CrewName = CharacterState;

export type Sound = { kind: 'crew'; name: CrewName } | { kind: 'file'; path: string; hash: string };

export type SoundProblem = 'not_audio' | 'too_large' | 'too_long' | 'pack_full';
