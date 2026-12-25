import type { Sound } from '../../domain/character';
import type { SoundTools } from '../../ports/native';
import { toPayload, type NativeModuleApi } from './nativeModule';
import { parsePlayed, parseSavedSound } from './parse';

export class ExpoSoundTools implements SoundTools {
  constructor(private readonly native: NativeModuleApi) {}

  async save(uri: string, folder: string) {
    return parseSavedSound(await this.native.saveSound(uri, folder));
  }

  async play(s: Sound) {
    return parsePlayed(await this.native.playSound(toPayload(s)));
  }

  stop(): Promise<void> {
    return this.native.stopSound();
  }
}
