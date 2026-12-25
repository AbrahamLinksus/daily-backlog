import type { NativeBridge, PublishPayload } from '../../ports/native';
import { toPayload, type NativeModuleApi } from './nativeModule';
import { parseActions, parsePublishResult } from './parse';

export class ExpoNativeBridge implements NativeBridge {
  constructor(private readonly native: NativeModuleApi) {}

  async readActions() {
    return parseActions(await this.native.readActions());
  }

  async publish(p: PublishPayload) {
    return parsePublishResult(await this.native.publish(toPayload(p)));
  }

  onActionsRecorded(cb: () => void): () => void {
    const subscription = this.native.addListener('actionsRecorded', cb);
    return () => subscription.remove();
  }
}
