import type { WidgetHost } from '../../ports/native';
import type { NativeModuleApi } from './nativeModule';
import { parsePinned } from './parse';

export class ExpoWidgetHost implements WidgetHost {
  constructor(private readonly native: NativeModuleApi) {}

  async canPin() {
    try {
      return parsePinned(await this.native.canPinWidget());
    } catch {
      return false;
    }
  }

  async requestPin() {
    return parsePinned(await this.native.requestPinWidget());
  }
}
