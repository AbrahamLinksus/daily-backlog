import type { Clock24, Day } from '../../domain/dates';
import type { SystemDialogs } from '../../ports/native';
import { toPayload, type NativeModuleApi } from './nativeModule';
import { parsePickedDay, parsePickedTime } from './parse';

export class ExpoSystemDialogs implements SystemDialogs {
  constructor(private readonly native: NativeModuleApi) {}

  async pickDate(start: Day | null, min: Day | null) {
    return parsePickedDay(await this.native.pickDate(toPayload({ start, min })));
  }

  async pickTime(start: Clock24 | null) {
    return parsePickedTime(await this.native.pickTime(toPayload({ start })));
  }
}
