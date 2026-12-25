import { dateWallClock, zoneWallClock, type Now } from '../../domain/dates';
import type { ClockPort } from '../../ports/clock';
import type { Logger } from '../../ports/logger';

/** One log line for the whole process. */
let reported = false;

/** The phone's clock and calendar. */
export class SystemClock implements ClockPort {
  private logger: Logger | null = null;

  /** The logger is built on the clock, so it is handed over afterwards. */
  logTo(logger: Logger): void {
    this.logger = logger;
  }

  now(): Now {
    const ms = new Date().getTime();
    const zoned = zoneWallClock(ms);
    if (zoned) return { ms, ...zoned };
    this.report();
    return { ms, ...dateWallClock(ms) };
  }

  private report(): void {
    if (reported || !this.logger) return;
    // Set first: the logger asks this clock for the time.
    reported = true;
    this.logger.log('clock.zone_fallback');
  }
}
