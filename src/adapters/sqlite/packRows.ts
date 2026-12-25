/** Reading the three pack tables. A row of a state this version does not know is left out. */
import type { Pack, PackOrigin, PackPicture, PackSound } from '../../domain/packs';
import type { CharacterState } from '../../domain/task';
import type { SqlTx } from '../../ports/sql';
import { int, optional, parsed, text, type Row } from './rowFields';

const STATES: readonly CharacterState[] = [
  'nothing_done',
  'started',
  'over_halfway',
  'nearly_there',
  'all_done',
  'given_up',
];

const oneOf =
  <T extends string>(allowed: readonly T[]) =>
  (value: string): T | null =>
    allowed.find((item) => item === value) ?? null;

const origin = parsed(oneOf<PackOrigin>(['included', 'imported', 'made']));
const soundType = parsed(oneOf<PackSound['type']>(['mp3', 'm4a', 'ogg', 'wav']));

function picture(row: Row): PackPicture {
  const file = text(row, 'file');
  return {
    file,
    stillFile: optional(row, 'still_file', text) ?? file,
    mirror: int(row, 'mirror') !== 0,
    width: int(row, 'width'),
    height: int(row, 'height'),
    animated: int(row, 'animated') !== 0,
  };
}

const sound = (row: Row): PackSound => ({
  file: text(row, 'file'),
  hash: text(row, 'hash'),
  type: soundType(row, 'type'),
  bytes: int(row, 'bytes'),
  durationMs: int(row, 'duration_ms'),
});

/** The rows of one pack, by state. */
function byState<T>(rows: Row[], packId: string, read: (row: Row) => T) {
  const found: Partial<Record<CharacterState, T>> = {};
  for (const row of rows.filter((r) => r.pack_id === packId)) {
    const state = oneOf(STATES)(text(row, 'state'));
    if (state) found[state] = read(row);
  }
  return found;
}

export async function readPacks(from: Pick<SqlTx, 'read'>): Promise<Pack[]> {
  const packs = await from.read<Row>('SELECT * FROM packs ORDER BY rowid');
  const pictures = await from.read<Row>('SELECT * FROM pack_pictures');
  const sounds = await from.read<Row>('SELECT * FROM pack_sounds');
  return packs.map((row) => {
    const id = text(row, 'id');
    return {
      id,
      name: text(row, 'name'),
      origin: origin(row, 'origin'),
      pictures: byState(pictures, id, picture),
      sounds: byState(sounds, id, sound),
    };
  });
}
