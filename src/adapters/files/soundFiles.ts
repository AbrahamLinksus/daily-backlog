/** Sound files in the app's private folder, `packs/<packId>/sounds` (LLD §8.7). */
import { Directory, File, Paths } from 'expo-file-system';

import type { Sound } from '../../domain/character';
import type { SoundFiles } from '../../ports/files';

const STORED = /^([0-9a-f]{64})\.(mp3|m4a|ogg|wav)$/;

export class ExpoSoundFiles implements SoundFiles {
  async pick(): Promise<string | null> {
    const picked = await File.pickFileAsync({ mimeTypes: 'audio/*' });
    return picked.canceled ? null : picked.result.uri;
  }

  folder(packId: string): string {
    return `packs/${packId}/sounds`;
  }

  newest(packId: string): Sound | null {
    const [newest] = this.stored(packId).sort(
      (a, b) => (b.lastModified ?? 0) - (a.lastModified ?? 0),
    );
    const hash = newest && STORED.exec(newest.name)?.[1];
    if (!newest || !hash) return null;
    return { kind: 'file', path: `${this.folder(packId)}/${newest.name}`, hash };
  }

  removeOthers(packId: string, keep: string): void {
    this.stored(packId)
      .filter((file) => !keep.endsWith(`/${file.name}`))
      .forEach((file) => file.delete());
  }

  private stored(packId: string): File[] {
    const folder = new Directory(Paths.document, this.folder(packId));
    if (!folder.exists) return [];
    return folder
      .list()
      .filter((item): item is File => item instanceof File && STORED.test(item.name));
  }
}
