import type { Art } from '../../domain/packs';
import { CrewPicture, type CrewMotion } from '../crew/CrewPicture';
import { PackPicture } from './PackPicture';

interface Props {
  art: Art;
  width: number;
  height: number;
  /** The Crew's eyes, lean and blink. */
  motion: CrewMotion;
  /** For an animated pack picture. */
  playing: boolean;
  onFail: (uri: string) => void;
}

/** One of The Crew, or a pack's file. The line beside it says it all. */
export function CharacterPicture({ art, motion, ...file }: Props) {
  if (art.kind === 'crew') {
    return <CrewPicture name={art.name} width={file.width} motion={motion} />;
  }
  return <PackPicture key={art.uri} art={art} {...file} />;
}
