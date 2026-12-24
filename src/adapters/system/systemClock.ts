import { clockOf, dayOf, type Now } from '../../domain/dates';
import type { ClockPort } from '../../ports/clock';

/** The phone's clock and calendar. */
export class SystemClock implements ClockPort {
  now(): Now {
    const date = new Date();
    return {
      ms: date.getTime(),
      day: dayOf(date.getFullYear(), date.getMonth() + 1, date.getDate()),
      time: clockOf(date.getHours(), date.getMinutes()),
    };
  }
}
