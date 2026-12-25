/** Pack folders in the app's private folder, `packs/<packId>` (LLD §8.5). */
import { Directory, File, Paths } from 'expo-file-system';

import type { PackFiles } from '../../ports/files';

const PACKS = 'packs';
/** Only a folder named as a UUID is a pack's: nothing else is ever listed or deleted. */
const PACK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The forms the native module stores. Only these are ever listed or deleted one by one. */
const PICTURE = /^[A-Za-z0-9_-]{1,64}\.(png|webp|jpg|gif)$/;
const SOUND = /^sounds\/[0-9a-f]{64}\.(mp3|m4a|ogg|wav)$/;

function isStored(path: string): boolean {
  const [root, id = '', ...rest] = path.split('/');
  const name = rest.join('/');
  return root === PACKS && PACK_ID.test(id) && (PICTURE.test(name) || SOUND.test(name));
}

/** The names of the files in a folder of the private folder. */
function fileNames(path: string): string[] {
  const folder = new Directory(Paths.document, path);
  if (!folder.exists) return [];
  return folder
    .list()
    .filter((item) => item instanceof File)
    .map((item) => item.name);
}

export class ExpoPackFiles implements PackFiles {
  uri(path: string): string | null {
    const file = new File(Paths.document, path);
    return file.exists && file.size > 0 ? file.uri : null;
  }

  folders(): string[] {
    const root = new Directory(Paths.document, PACKS);
    if (!root.exists) return [];
    return root
      .list()
      .filter((item) => item instanceof Directory && PACK_ID.test(item.name))
      .map((item) => item.name);
  }

  removeFolder(packId: string): void {
    if (!PACK_ID.test(packId)) return;
    const folder = new Directory(Paths.document, `${PACKS}/${packId}`);
    if (folder.exists) folder.delete();
  }

  stored(packId: string): string[] {
    if (!PACK_ID.test(packId)) return [];
    const folder = `${PACKS}/${packId}`;
    const sounds = `${folder}/sounds`;
    return [
      ...fileNames(folder).map((name) => `${folder}/${name}`),
      ...fileNames(sounds).map((name) => `${sounds}/${name}`),
    ].filter(isStored);
  }

  remove(path: string): void {
    if (!isStored(path)) return;
    const file = new File(Paths.document, path);
    if (file.exists) file.delete();
  }

  size(path: string): number {
    const file = new File(Paths.document, path);
    return file.exists ? file.size : 0;
  }
}
