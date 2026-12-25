/** The waits Notion asks for (LLD §5.3 D), kept well inside the sync lease of 2 minutes. */
import { NotionBusyError } from '../../domain/errors';
import type { ClockPort } from '../../ports/clock';

const DEFAULT_WAIT_S = 30;
/** All waits of one request together. */
const LONGEST_WAIT_MS = 60_000;
const MOST_WAITS = 3;

export interface Refusal {
  path: string;
  status: number;
  code: string;
  retryAfter: string | null;
}

function msOf(header: string | null): number {
  const seconds = header === null || header.trim() === '' ? Number.NaN : Number(header);
  return 1000 * (Number.isFinite(seconds) && seconds >= 0 ? seconds : DEFAULT_WAIT_S);
}

export class RateLimit {
  private until = 0;
  private lengthMs = 0;
  private readonly stops = new Set<() => void>();

  constructor(
    private readonly clock: ClockPort,
    private readonly sleep: (ms: number) => Promise<void>,
  ) {}

  /** Throws while Notion's wait is running. A clock set back never makes it longer. */
  check(path: string): void {
    const now = this.clock.now().ms;
    if (now >= this.until) return;
    this.until = Math.min(this.until, now + this.lengthMs);
    throw new NotionBusyError(path, this.until);
  }

  /** Ends every wait that is running; its request fails as busy. */
  cancel(): void {
    this.stops.forEach((stop) => stop());
  }

  /**
   * Waits as long as Notion asks and answers how long. Gives up when the request would wait over a
   * minute in all, has waited three times or is cancelled; nothing is then sent until Notion's time.
   */
  async waitOut(refusal: Refusal, waits: number, waitedMs: number): Promise<number> {
    const ms = msOf(refusal.retryAfter);
    const until = this.clock.now().ms + ms;
    const allowed = waits < MOST_WAITS && waitedMs + ms <= LONGEST_WAIT_MS;
    if (allowed && !(await this.cancelledDuring(ms))) return ms;
    this.until = until;
    this.lengthMs = ms;
    throw new NotionBusyError(refusal.path, until, refusal.status, refusal.code);
  }

  private async cancelledDuring(ms: number): Promise<boolean> {
    let stop = (): void => {};
    const cancelled = new Promise<boolean>((done) => {
      stop = () => done(true);
    });
    this.stops.add(stop);
    try {
      return await Promise.race([this.sleep(ms).then(() => false), cancelled]);
    } finally {
      this.stops.delete(stop);
    }
  }
}
