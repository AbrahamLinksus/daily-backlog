/** The Crew's generated pictures (LLD §8.6), made by scripts/build-crew.mjs. */
import type { ImageRequireSource } from 'react-native';

import eyes from '../../../assets/crew/generated/crew-eyes.json';
import type { CrewName } from '../../domain/character';
import { pupilTravel } from './motion';

export interface Eye {
  pupil: boolean;
  cx: number;
  cy: number;
  r: number;
  fill: string;
  /** The way it looks toward the tasks, in drawing units. */
  travel: { x: number; y: number };
}

export interface CrewArt {
  /** The trimmed drawing's size in its own units. */
  width: number;
  height: number;
  /** What is drawn under and over the eyes, both in the whole drawing's view box. */
  back: ImageRequireSource;
  front: ImageRequireSource;
  /** In drawing order. */
  eyes: Eye[];
}

/** A pupil belongs to the last white before it that is larger: a highlight is a smaller one. */
function withTravel(list: Omit<Eye, 'travel'>[]): Eye[] {
  return list.map((eye, index) => {
    const before = list.slice(0, index);
    const white = before.reverse().find((other) => !other.pupil && other.r > eye.r);
    const travel = eye.pupil && white ? pupilTravel(eye, white) : { x: 0, y: 0 };
    return { ...eye, travel };
  });
}

const art = (name: CrewName, back: ImageRequireSource, front: ImageRequireSource): CrewArt => ({
  ...eyes[name],
  eyes: withTravel(eyes[name].eyes),
  back,
  front,
});

export const CREW_ART: Record<CrewName, CrewArt> = {
  nothing_done: art(
    'nothing_done',
    require('../../../assets/crew/generated/nothing_done-back.svg'),
    require('../../../assets/crew/generated/nothing_done-front.svg'),
  ),
  started: art(
    'started',
    require('../../../assets/crew/generated/started-back.svg'),
    require('../../../assets/crew/generated/started-front.svg'),
  ),
  over_halfway: art(
    'over_halfway',
    require('../../../assets/crew/generated/over_halfway-back.svg'),
    require('../../../assets/crew/generated/over_halfway-front.svg'),
  ),
  nearly_there: art(
    'nearly_there',
    require('../../../assets/crew/generated/nearly_there-back.svg'),
    require('../../../assets/crew/generated/nearly_there-front.svg'),
  ),
  all_done: art(
    'all_done',
    require('../../../assets/crew/generated/all_done-back.svg'),
    require('../../../assets/crew/generated/all_done-front.svg'),
  ),
  given_up: art(
    'given_up',
    require('../../../assets/crew/generated/given_up-back.svg'),
    require('../../../assets/crew/generated/given_up-front.svg'),
  ),
};
