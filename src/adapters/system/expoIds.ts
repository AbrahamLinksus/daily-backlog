import { uuid } from 'expo';

import type { IdPort } from '../../ports/native';

export class ExpoIds implements IdPort {
  newId(): string {
    return uuid.v4();
  }
}
