/** Android's own pickers, which need no permission (LLD §8.7). */
import { Directory, File } from 'expo-file-system';
import { launchImageLibraryAsync } from 'expo-image-picker';

import type { PackPickers } from '../../ports/pickers';
import { isCancelled } from './pickCancelled';
import type { PickerGuard } from './pickerGuard';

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

async function pickImage(): Promise<string | null> {
  // At quality 1 the chosen file is copied as it is, so an animation stays.
  const picked = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  return picked.canceled ? null : (picked.assets[0]?.uri ?? null);
}

export class ExpoPackPickers implements PackPickers {
  constructor(private readonly guard: PickerGuard) {}

  pickPicture(): Promise<string | null> {
    return this.guard.run(pickImage);
  }

  pickSound(): Promise<string | null> {
    return this.guard.run(() => pickFile('audio/*'));
  }

  /** Any file: downloads give a pack several types, and the import checks what is in it. */
  pickPackFile(): Promise<string | null> {
    return this.guard.run(() => pickFile('*/*'));
  }

  pickFolder(): Promise<string | null> {
    return this.guard.run(() => unlessClosed(() => Directory.pickDirectoryAsync()));
  }
}
