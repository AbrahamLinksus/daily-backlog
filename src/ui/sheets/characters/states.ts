import type { CharacterState } from '../../../domain/task';

/** The six states, in the order of the editor. */
export const STATES: CharacterState[] = [
  'nothing_done',
  'started',
  'over_halfway',
  'nearly_there',
  'all_done',
  'given_up',
];
