/** Pack folders and the packs that came with the app, all made up. */
import { filesOf, type Pack } from '../../src/domain/packs';
import type { CharacterState } from '../../src/domain/task';
import type { PackFiles } from '../../src/ports/files';
import type { Logger } from '../../src/ports/logger';
import type { ImportedPack, PictureTools } from '../../src/ports/native';
import { PackReader } from '../../src/services/packReader';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const HASH = 'b'.repeat(64);
export const FIRST = 'first.pack.json';
export const SECOND = 'second.pack.json';

/** A disk of paths under the app's private folder. */
export class FakePackFiles implements PackFiles {
  readonly disk = new Set<string>();

  uri(path: string) {
    return this.disk.has(path) ? `file:///app/${path}` : null;
  }

  folders() {
    const names = [...this.disk].map((path) => path.split('/')[1] ?? '');
    return [...new Set(names)].filter((name) => UUID.test(name));
  }

  removeFolder(id: string) {
    for (const path of this.disk) if (path.startsWith(`packs/${id}/`)) this.disk.delete(path);
  }
}

/** Each asset is a pack name, or the error its import ends with. */
export class FakeAssets implements Pick<PictureTools, 'importPack' | 'includedPacks'> {
  assets = new Map<string, string | Error>([
    [FIRST, 'Blue squares'],
    [SECOND, 'Red circles'],
  ]);
  imports = 0;
  /** Runs after the files are written and before the answer. */
  afterFiles: (folder: string) => void = () => undefined;

  constructor(private readonly files: FakePackFiles) {}

  async includedPacks() {
    return [...this.assets.keys()];
  }

  async importPack(asset: string, folder: string): Promise<ImportedPack> {
    this.imports += 1;
    const name = this.assets.get(asset) ?? new Error('no asset');
    // As the port says: a refused import leaves nothing behind.
    if (name instanceof Error) throw name;
    const file = `${folder}/started.webp`;
    const soundFile = `${folder}/sounds/${HASH}.wav`;
    this.files.disk.add(file).add(soundFile);
    this.afterFiles(folder);
    return {
      name,
      pictures: {
        started: { file, stillFile: file, mirror: false, width: 4, height: 4, animated: false },
      },
      sounds: { started: { file: soundFile, hash: HASH, type: 'wav', bytes: 1, durationMs: 1 } },
      soundsDropped: 0,
    };
  }
}

const ALL_STATES: CharacterState[] = [
  'nothing_done',
  'started',
  'over_halfway',
  'nearly_there',
  'all_done',
  'given_up',
];

/** A pack with no pictures and one sound file, used for each of `states`. */
export function soundPack(id: string, file: string, hash = HASH, states = ALL_STATES): Pack {
  const sound = { file, hash, type: 'wav' as const, bytes: 1, durationMs: 1 };
  const sounds = Object.fromEntries(states.map((state) => [state, sound]));
  return { id, name: 'Test tones', origin: 'included', pictures: {}, sounds };
}

/** A `PackReader` over packs held in memory. `add` also puts the sound files on the disk. */
export function packShelf(logger: Pick<Logger, 'log'>) {
  const files = new FakePackFiles();
  const rows: Pack[] = [];
  const store = { all: async () => [...rows] };
  const reader = new PackReader({ packs: store, files, logger });
  const add = (pack: Pack) => {
    rows.push(pack);
    filesOf(pack).forEach((path) => files.disk.add(path));
  };
  return { reader, store, files, add };
}
