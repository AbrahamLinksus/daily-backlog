/** One request at a time to Notion, with its waits and retries (LLD §5.2, §5.3 D). */
import {
  NoAccessError,
  NotionDataError,
  NotionOfflineError,
  NotionRequestError,
  NotionUnavailableError,
} from '../../domain/errors';
import type { ClockPort } from '../../ports/clock';
import type { KeyVault } from '../../ports/store';
import { RateLimit } from './rateLimit';

const HOST = 'https://api.notion.com';
const VERSION = '2026-12-01';
const TIMEOUT_MS = 15_000;
const GAP_MS = 350;
const RETRY_MS = [1000, 2000, 4000];
const JITTER = 0.3;
const KEY_SHAPE = /^[\x21-\x7e]+$/;
const CODE_SHAPE = /^[a-z_]{1,40}$/;

export interface FetchInit {
  method: string;
  headers: Record<string, string>;
  body?: string;
  signal: AbortSignal;
  /** A redirect is an error: the body would go to another address, or the write be lost. */
  redirect: 'error';
  credentials: 'omit';
}

export type Fetch = (
  url: string,
  init: FetchInit,
) => Promise<{
  status: number;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}>;

export interface TransportDeps {
  fetch: Fetch;
  vault: Pick<KeyVault, 'get'>;
  clock: ClockPort;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

export interface NotionRequest {
  method: 'GET' | 'POST' | 'PATCH';
  path: string;
  query?: string;
  body?: unknown;
  /** A create is never sent again after it may have been saved. */
  create?: boolean;
}

interface Answer {
  status: number;
  retryAfter: string | null;
  text: string;
}

const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

function json(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Notion's error code; anything that does not look like one is left out. */
function codeOf(text: string): string {
  const body = json(text);
  if (typeof body !== 'object' || body === null || !('code' in body)) return '';
  const { code } = body;
  return typeof code === 'string' && CODE_SHAPE.test(code) ? code : '';
}

const isBusy = (status: number): boolean => status === 429 || status === 529;
const isPassing = (status: number): boolean => status === 409 || (status >= 500 && status !== 529);

function refusal({ path }: NotionRequest, { status, text }: Answer): Error {
  const code = codeOf(text);
  if (status === 401 || status === 403) return new NoAccessError(path, status, code);
  if (isPassing(status)) return new NotionUnavailableError(path, status, code);
  return new NotionRequestError(path, status, code);
}

export class NotionTransport {
  private tail: Promise<unknown> = Promise.resolve();
  private sentAt: number | null = null;
  private readonly limit: RateLimit;
  private skew = 0;

  constructor(private readonly deps: TransportDeps) {
    this.limit = new RateLimit(deps.clock, deps.sleep ?? pause);
  }

  cancelWaits(): void {
    this.limit.cancel();
  }

  skewMs(): number {
    return this.skew;
  }

  /** The parsed body of a 2xx answer. */
  send(request: NotionRequest): Promise<unknown> {
    const result = this.tail.then(() => this.run(request));
    this.tail = result.catch(() => undefined);
    return result;
  }

  private async run(request: NotionRequest): Promise<unknown> {
    let failed = 0;
    let waits = 0;
    let waitedMs = 0;
    for (;;) {
      const answer = await this.attempt(request).catch((error: unknown) => {
        if (error instanceof NotionUnavailableError && this.mayRetry(request, failed)) return null;
        throw error;
      });
      if (answer && answer.status >= 200 && answer.status < 300)
        return this.bodyOf(request, answer);
      if (answer && isBusy(answer.status)) {
        const { status, retryAfter, text } = answer;
        const refused = { path: request.path, status, code: codeOf(text), retryAfter };
        waitedMs += await this.limit.waitOut(refused, waits++, waitedMs);
      } else if (!answer || (isPassing(answer.status) && this.mayRetry(request, failed))) {
        await this.backOff(failed++);
      } else {
        throw refusal(request, answer);
      }
    }
  }

  private mayRetry(request: NotionRequest, failed: number): boolean {
    return !request.create && failed < RETRY_MS.length;
  }

  private backOff(failed: number): Promise<void> {
    const random = this.deps.random ?? Math.random;
    const wait = (RETRY_MS[failed] ?? 0) * (1 + JITTER * random());
    return (this.deps.sleep ?? pause)(Math.round(wait));
  }

  private bodyOf({ path }: NotionRequest, { status, text }: Answer): unknown {
    const body = json(text);
    if (body === undefined) throw new NotionDataError(path, status);
    return body;
  }

  private async attempt(request: NotionRequest): Promise<Answer> {
    this.limit.check(request.path);
    const key = await this.deps.vault.get();
    // A key that no header can hold is never sent: `fetch` would quote it in its own error.
    if (key === null || !KEY_SHAPE.test(key)) throw new NoAccessError(request.path);
    await this.space();
    return this.withLimit(request, key);
  }

  private async space(): Promise<void> {
    const { clock, sleep } = this.deps;
    if (this.sentAt !== null) {
      // Capped, so a clock set back does not hold the queue.
      const wait = Math.min(GAP_MS, this.sentAt + GAP_MS - clock.now().ms);
      if (wait > 0) await (sleep ?? pause)(wait);
    }
    this.sentAt = clock.now().ms;
  }

  private async withLimit(request: NotionRequest, key: string): Promise<Answer> {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        abort.abort();
        reject(new NotionUnavailableError(request.path, null, 'timeout'));
      }, TIMEOUT_MS);
    });
    try {
      return await Promise.race([this.exchange(request, key, abort.signal), limit]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async exchange(
    { method, path, query, body }: NotionRequest,
    key: string,
    signal: AbortSignal,
  ): Promise<Answer> {
    const headers = {
      Authorization: `Bearer ${key}`,
      'Notion-Version': VERSION,
      'Content-Type': 'application/json',
    };
    const url = `${HOST}${path}${query ? `?${query}` : ''}`;
    const sent = body === undefined ? {} : { body: JSON.stringify(body) };
    try {
      const answer = await this.deps.fetch(url, {
        method,
        headers,
        signal,
        redirect: 'error',
        credentials: 'omit',
        ...sent,
      });
      this.readSkew(answer.headers.get('date'));
      const retryAfter = answer.headers.get('retry-after');
      return { status: answer.status, retryAfter, text: await answer.text() };
    } catch {
      // The cause is dropped: it may quote the request.
      throw new NotionOfflineError(path);
    }
  }

  private readSkew(date: string | null): void {
    const theirs = date === null ? Number.NaN : Date.parse(date);
    if (!Number.isNaN(theirs)) this.skew = theirs - this.deps.clock.now().ms;
  }
}
