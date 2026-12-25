/** Answers in Notion's shape, made in code, and a fetch that gives them out. */
import { NotionClient } from '../../../src/adapters/notion/notionClient';
import type { FetchInit } from '../../../src/adapters/notion/transport';
import { FakeClock } from '../../fakes/fakes';

export const DS = '00000000-0000-4000-8000-00000000d501';
export const PAGE = '00000000-0000-4000-8000-000000000001';

const part = (content: string) => ({ type: 'text', plain_text: content });

export const properties = (): Record<string, Record<string, unknown>> => ({
  Name: { type: 'title', title: [part('Made-up '), part('task')] },
  Day: { type: 'date', date: { start: '2026-12-24T09:30:00.000+01:00', end: null } },
  Deadline: { type: 'date', date: null },
  Done: { type: 'checkbox', checkbox: false },
  'Done on': { type: 'date', date: null },
  Notes: { type: 'rich_text', rich_text: [] },
  Source: { type: 'select', select: { name: 'Chat' } },
  'Plain labels': { type: 'checkbox', checkbox: true },
  'Done label': { type: 'rich_text', rich_text: [part('Done it')] },
  'Snooze label': { type: 'rich_text', rich_text: [] },
  'Tomorrow label': { type: 'rich_text', rich_text: [] },
  'Pick label': { type: 'rich_text', rich_text: [] },
});

export const page = (over: Record<string, unknown> = {}) => ({
  object: 'page',
  id: PAGE,
  created_time: '2026-12-20T08:00:00.000Z',
  last_edited_time: '2026-12-23T10:15:00.000Z',
  in_trash: false,
  parent: { type: 'data_source_id', data_source_id: DS },
  properties: properties(),
  ...over,
});

export const list = (results: unknown[], next: string | null = null) => ({
  object: 'list',
  results,
  has_more: next !== null,
  next_cursor: next,
});

export interface Reply {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}

export interface Sent {
  url: string;
  init: FetchInit;
  at: number;
}

/**
 * A client on a clock that only `sleep` moves. Each request takes the next reply; an Error is
 * thrown as `fetch` throws one, and 'silence' never answers.
 */
export function client(
  replies: (Reply | Error | 'silence')[],
  key: string | null = 'test-key',
  random = 0,
) {
  const clock = new FakeClock();
  const sent: Sent[] = [];
  const slept: number[] = [];
  const notion = new NotionClient({
    clock,
    vault: { get: async () => key },
    random: () => random,
    sleep: async (ms) => {
      slept.push(ms);
      clock.value = { ...clock.value, ms: clock.value.ms + ms };
    },
    fetch: async (url, init) => {
      sent.push({ url, init, at: clock.value.ms });
      const reply = replies.shift();
      if (reply === undefined) throw new Error('no reply left');
      if (reply instanceof Error) throw reply;
      if (reply === 'silence') return new Promise<never>(() => {});
      const { status = 200, body = {}, headers = {} } = reply;
      return {
        status,
        headers: { get: (name) => headers[name] ?? null },
        text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
      };
    },
  });
  const bodyOf = (n: number): unknown => JSON.parse(sent[n]?.init.body ?? 'null');
  return { notion, sent, slept, clock, bodyOf };
}
