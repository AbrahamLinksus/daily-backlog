/** Character packs: what a pack is and what it shows and sounds like (LLD §8.1, §8.7). */
import type { Sound } from './character';
import type { CharacterState } from './task';
import { characterText } from './text';

/** The Crew is built in: it has no row and no folder. */
export const CREW_PACK_ID = 'crew';
export const PACK_NAME_LIMIT = 30;
/** A pack file, its pictures and sounds included, is at most this large (LLD §8.2). */
export const PACK_BYTES_LIMIT = 40_000_000;
/**
 * The folder of the sound chosen on the M1 test screen. It has no row, but it is not left by a
 * cut-off import, and deleting it is the owner's decision: the clean-up keeps it until then.
 */
export const M1_SOUND_PACK_ID = '00000000-0000-4000-8000-0000000000f1';

export type PackOrigin = 'included' | 'imported' | 'made';

/** Paths are relative to the app's private folder. */
export interface PackPicture {
  file: string;
  stillFile: string;
  mirror: boolean;
  width: number;
  height: number;
  animated: boolean;
}

export interface PackSound {
  file: string;
  hash: string;
  type: 'mp3' | 'm4a' | 'ogg' | 'wav';
  bytes: number;
  durationMs: number;
}

export interface Pack {
  id: string;
  name: string;
  origin: PackOrigin;
  pictures: Partial<Record<CharacterState, PackPicture>>;
  sounds: Partial<Record<CharacterState, PackSound>>;
}

export interface PackSummary {
  id: string;
  name: string;
  /** Null for The Crew. */
  origin: PackOrigin | null;
}

export type Art =
  | { kind: 'crew'; name: CharacterState }
  | {
      kind: 'file';
      uri: string;
      stillUri: string;
      mirror: boolean;
      width: number;
      height: number;
      animated: boolean;
    };

/** The address of a stored file, or null if it is missing. */
export type Locate = (path: string) => string | null;

export const CREW_SUMMARY: PackSummary = {
  id: CREW_PACK_ID,
  name: characterText.crewName,
  origin: null,
};

export const summaryOf = ({ id, name, origin }: Pack): PackSummary => ({ id, name, origin });

/** A pack without the picture, or with a file that is gone, shows The Crew. */
export function artOf(pack: Pack | undefined, state: CharacterState, locate: Locate): Art {
  const crew: Art = { kind: 'crew', name: state };
  const picture = pack?.pictures[state];
  if (!picture) return crew;
  const uri = locate(picture.file);
  const stillUri = locate(picture.stillFile);
  if (uri === null || stillUri === null) return crew;
  const { mirror, width, height, animated } = picture;
  return { kind: 'file', uri, stillUri, mirror, width, height, animated };
}

/**
 * Null is the phone's default sound. Only The Crew has The Crew's tones: another pack without a
 * sound does not borrow them.
 */
export function soundOf(
  packId: string,
  pack: Pack | undefined,
  state: CharacterState,
  locate: Locate,
): Sound | null {
  if (packId === CREW_PACK_ID) return { kind: 'crew', name: state };
  const sound = pack?.sounds[state];
  if (!sound || locate(sound.file) === null) return null;
  return { kind: 'file', path: sound.file, hash: sound.hash };
}

/** Every file the pack's rows name. */
export function filesOf(pack: Pack): string[] {
  return [
    ...Object.values(pack.pictures).flatMap((p) => [p.file, p.stillFile]),
    ...Object.values(pack.sounds).map((s) => s.file),
  ];
}

/** Cut by characters, so that no emoji is split in half. */
const cut = (name: string, length: number): string =>
  Array.from(name).slice(0, length).join('').trimEnd();

/** `name`, or "name 2", "name 3" and so on if it is taken. Never over the length limit. */
export function freeName(name: string, taken: string[]): string {
  const used = new Set(taken);
  const base = cut(name, PACK_NAME_LIMIT);
  let free = base;
  for (let n = 2; used.has(free); n += 1) {
    const suffix = ` ${n}`;
    free = cut(base, PACK_NAME_LIMIT - suffix.length) + suffix;
  }
  return free;
}

const SOUND_MIME: Record<PackSound['type'], string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
};

const imageMime = (file: string): string => {
  const ending = file.slice(file.lastIndexOf('.') + 1);
  return `image/${ending === 'jpg' ? 'jpeg' : ending}`;
};

/** How long `bytes` are in base64. */
const encoded = (bytes: number): number => 4 * Math.ceil(bytes / 3);

/** The most the longest name takes in the file: 6 bytes a character, as an escaped one does. */
const NAME_BYTES = 6 * PACK_NAME_LIMIT;

/**
 * The size of the pack as a file: its JSON with every picture and sound in it (LLD §8.7). Never
 * under: the name counts as the longest one, and Mirror as off, so that neither a new name nor
 * Mirror can take a saved pack over the limit.
 */
export function packFileBytes(pack: Pack, sizeOf: (path: string) => number): number {
  const states: Record<string, Record<string, unknown>> = {};
  let data = 0;
  for (const [state, { file }] of Object.entries(pack.pictures)) {
    states[state] = { image: `data:${imageMime(file)};base64,`, mirror: false };
    data += encoded(sizeOf(file));
  }
  for (const [state, { file, type }] of Object.entries(pack.sounds)) {
    states[state] = { ...states[state], sound: `data:${SOUND_MIME[type]};base64,` };
    data += encoded(sizeOf(file));
  }
  const empty = JSON.stringify({ format: 1, name: '', states });
  return empty.length + NAME_BYTES + data;
}

/** The name a saved pack file is given. The phone adds a number if the folder has it already. */
export function packFileName(name: string): string {
  const words = name.toLowerCase().split(/[\\/:*?"<>|.\s]+/);
  return `${words.filter(Boolean).join('-') || 'pack'}.pack.json`;
}
