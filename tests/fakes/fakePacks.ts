/** Pack folders and the packs that came with the app, all made up. */
import { filesOf, type Pack } from '../../src/domain/packs';
import type { CharacterState } from '../../src/domain/task';
import type { PackFiles } from '../../src/ports/files';
import type { Logger } from '../../src/ports/logger';
import type {
  ImportedPack,
  PackManifest,
  PictureTools,
  SavedPicture,
  SoundTools,
} from '../../src/ports/native';
import { PackReader } from '../../src/services/packReader';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const HASH = 'b'.repeat(64);
export const FIRST = 'first.pack.json';
export const SECOND = 'second.pack.json';

/** A disk of paths under the app's private folder. */
export class FakePackFiles implements PackFiles {
  readonly disk = new Set<string>();
  /** Bytes by path; a file without one has 1 byte. */
  readonly sizes = new Map<string, number>();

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

  stored(id: string) {
    return [...this.disk].filter((path) => path.startsWith(`packs/${id}/`));
  }

  remove(path: string) {
    this.disk.delete(path);
  }

  size(path: string) {
    return this.disk.has(path) ? (this.sizes.get(path) ?? 1) : 0;
  }
}

/** Each asset is a pack name, or the error its import ends with. */
export class FakeAssets implements PictureTools {
  assets = new Map<string, string | Error>([
    [FIRST, 'Blue squares'],
    [SECOND, 'Red circles'],
  ]);
  imports = 0;
  /** Runs after the files are written and before the answer. */
  afterFiles: (folder: string) => void = () => undefined;

  /** Runs after a picture is stored and before the answer. */
  afterPicture: (path: string) => void | Promise<void> = () => undefined;
  /** The size of the next stored picture. */
  pictureBytes = 1;
  readonly exports: { manifest: PackManifest; folderUri: string; fileName: string }[] = [];
  /** Held by a test to stand for a folder that hangs or refuses. */
  exporting: (folderUri: string) => Promise<void> = async () => undefined;
  /** The names of the files written whole. */
  readonly written: string[] = [];
  private saves: Promise<unknown> = Promise.resolve();

  constructor(private readonly files: FakePackFiles) {}

  async inspect() {
    return { cutOff: true, seeThrough: false, animated: false };
  }

  async save(_uri: string, folder: string, name: string): Promise<SavedPicture> {
    const file = `${folder}/${name}.webp`;
    this.files.disk.add(file);
    this.files.sizes.set(file, this.pictureBytes);
    await this.afterPicture(file);
    return { file, stillFile: file, width: 4, height: 4, animated: false };
  }

  /** As on the phone: one save at a time, which reads the stored files when its turn comes. */
  exportPack(manifest: PackManifest, folderUri: string, fileName: string): Promise<void> {
    this.exports.push({ manifest, folderUri, fileName });
    const turn = this.saves.then(async () => {
      const items = [...Object.values(manifest.pictures), ...Object.values(manifest.sounds)];
      if (items.some(({ file }) => !this.files.disk.has(file))) throw new Error('file gone');
      await this.exporting(folderUri);
      this.written.push(fileName);
    });
    this.saves = turn.catch(() => undefined);
    return turn;
  }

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

/** The chosen "file" is a letter: its sound is stored under 64 of them, as a hash would be. */
export class FakeSounds implements SoundTools {
  problem: 'not_audio' | 'too_large' | 'too_long' | null = null;
  bytes = 1;
  readonly played: unknown[] = [];
  stops = 0;
  /** A played sound is still heard: a test sets it false when the sound has ended. */
  playing = false;
  /** Runs after the file is stored and before the answer. */
  afterFile: (path: string) => void | Promise<void> = () => undefined;

  constructor(private readonly files: FakePackFiles) {}

  async save(uri: string, folder: string) {
    if (this.problem) return { problem: this.problem };
    const hash = uri.repeat(64).slice(0, 64);
    const file = `${folder}/${hash}.wav`;
    this.files.disk.add(file);
    this.files.sizes.set(file, this.bytes);
    await this.afterFile(file);
    return { file, hash, type: 'wav' as const, bytes: this.bytes, durationMs: 1 };
  }

  async play(sound: unknown) {
    this.played.push(sound);
    this.playing = true;
    return { muted: false };
  }

  async stop() {
    this.stops += 1;
    const was = this.playing;
    this.playing = false;
    return was;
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
