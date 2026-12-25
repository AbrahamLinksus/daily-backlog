import { NotAPackError, PictureRejectedError } from '../../domain/errors';
import type { PackManifest, PictureTools } from '../../ports/native';
import { toPayload, type NativeModuleApi } from './nativeModule';
import {
  parseImportedPack,
  parseIncludedPacks,
  parsePictureReport,
  parseSavedPicture,
} from './parse';

/** The module's refusal codes, as domain errors. Any other failure passes unchanged. */
const REFUSALS: Record<string, new (message: string) => Error> = {
  ERR_NOT_A_PACK: NotAPackError,
  ERR_BAD_PICTURE: PictureRejectedError,
};

async function refusing(call: Promise<string>): Promise<string> {
  try {
    return await call;
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? String(error.code) : '';
    const Refusal = REFUSALS[code];
    throw Refusal ? new Refusal(code) : error;
  }
}

export class ExpoPictureTools implements PictureTools {
  constructor(private readonly native: NativeModuleApi) {}

  async inspect(uri: string) {
    return parsePictureReport(await refusing(this.native.inspectPicture(uri)));
  }

  async save(uri: string, folder: string, name: string) {
    return parseSavedPicture(await refusing(this.native.savePicture(uri, folder, name)));
  }

  async importPack(uri: string, folder: string) {
    return parseImportedPack(await refusing(this.native.importPack(uri, folder)));
  }

  exportPack(manifest: PackManifest, folderUri: string, fileName: string): Promise<void> {
    return this.native.exportPack(toPayload(manifest), folderUri, fileName);
  }

  async includedPacks() {
    return parseIncludedPacks(await this.native.includedPacks());
  }
}
