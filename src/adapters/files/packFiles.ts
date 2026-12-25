/** Pack folders in the app's private folder, `packs/<packId>` (LLD §8.5). */
import { Directory, File, Paths } from 'expo-file-system';

import type { PackFiles } from '../../ports/files';

const PACKS = 'packs';
/** Only a folder named as a UUID is a pack's: nothing else is ever listed or deleted. */
const PACK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
}
