/** Android's own pickers, which need no permission (LLD §8.7). */
import { Directory, File } from 'expo-file-system';
import { launchImageLibraryAsync } from 'expo-image-picker';

import type { PackPickers } from '../../ports/pickers';

/** The library's code is made from a class name, which `consumer-rules.pro` keeps from R8. */
const isCancelled = (error: unknown): boolean =>
  error instanceof Error &&
  (('code' in error && error.code === 'ERR_PICKER_CANCELLED') ||
    error.message.includes('file picker was cancelled'));

async function unlessClosed(pick: () => Promise<{ uri: string }>): Promise<string | null> {
  try {
    return (await pick()).uri;
  } catch (error) {
    if (isCancelled(error)) return null;
    throw error;
  }
}

/**
 * The older form of the call: the newer one answers "cancelled" to every failure. It takes one
 * type only.
 */
const pickFile = (mimeType: string) =>
  unlessClosed(async () => {
    const picked = await File.pickFileAsync(undefined, mimeType);
    return Array.isArray(picked) ? { uri: picked[0]?.uri ?? '' } : picked;
  });

export class ExpoPackPickers implements PackPickers {
  async pickPicture(): Promise<string | null> {
    // At quality 1 the chosen file is copied as it is, so an animation stays.
    const picked = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    return picked.canceled ? null : (picked.assets[0]?.uri ?? null);
  }

  pickSound(): Promise<string | null> {
    return pickFile('audio/*');
  }

  /** Any file: downloads give a pack several types, and the import checks what is in it. */
  pickPackFile(): Promise<string | null> {
    return pickFile('*/*');
  }

  pickFolder(): Promise<string | null> {
    return unlessClosed(() => Directory.pickDirectoryAsync());
  }
}
