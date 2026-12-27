/** The backup folder, with its picker under the same guard as the other pickers. */
import type { NativeFolderApi } from '../native/nativeModule';
import { ExpoFolderAccess } from './folderAccess';
import type { PickerGuard } from './pickerGuard';

export class GuardedFolderAccess extends ExpoFolderAccess {
  constructor(
    native: NativeFolderApi,
    private readonly guard: PickerGuard,
  ) {
    super(native);
  }

  /** Only the picker is guarded: the check of the chosen folder, which can be slow, is not. */
  protected override launch(): Promise<string | null> {
    return this.guard.run(() => super.launch());
  }
}
