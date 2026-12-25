import { afterEach, expect, jest, test } from '@jest/globals';

import {
  NoAccessError,
  NotionBusyError,
  NotionOfflineError,
  NotionRequestError,
  NotionUnavailableError,
} from '../../../src/domain/errors';
import { NotionClient } from '../../../src/adapters/notion/notionClient';
import { FakeClock } from '../../fakes/fakes';
import { client, DS, page, PAGE } from './answers';

const ok = { body: page() };
const busy = (after?: string) => ({
  status: 429,
  body: { code: 'rate_limited' },
  headers: after === undefined ? {} : { 'retry-after': after },
});

afterEach(() => {
  jest.useRealTimers();
});

test('requests made together go one at a time, 350 ms apart', async () => {
  const { notion, sent } = client([ok, ok, ok]);

  await Promise.all([notion.getPage(PAGE), notion.getPage(PAGE), notion.getPage(PAGE)]);

  expect(sent.map(({ at }) => at)).toEqual([1000, 1350, 1700]);
});

test('a failed request does not hold up the next one', async () => {
  const { notion } = client([new TypeError('down'), ok]);

  const first = notion.getPage(PAGE);
  const second = notion.getPage(PAGE);

  await expect(first).rejects.toBeInstanceOf(NotionOfflineError);
  await expect(second).resolves.toMatchObject({ inTrash: false });
});

test.each([
  ['as long as Retry-After says', '7', 7000],
  ['30 s without Retry-After', undefined, 30000],
])('waits %s and sends again', async (_, after, waited) => {
  const { notion, slept, sent } = client([busy(after), ok]);

  await notion.getPage(PAGE);

  expect(slept).toEqual([waited]);
  expect(sent).toHaveLength(2);
});

test('over a minute it stops and sends nothing until then', async () => {
  const { notion, sent, clock } = client([busy('120'), ok]);

  await expect(notion.getPage(PAGE)).rejects.toMatchObject({ until: 121000, status: 429 });
  await expect(notion.getPage(PAGE)).rejects.toBeInstanceOf(NotionBusyError);
  expect(sent).toHaveLength(1);

  clock.value = { ...clock.value, ms: 121000 };
  await expect(notion.getPage(PAGE)).resolves.toMatchObject({ inTrash: false });
});

test('gives up after three waits', async () => {
  const { notion, slept } = client([busy('1'), busy('1'), busy('1'), busy('1')]);

  await expect(notion.getPage(PAGE)).rejects.toBeInstanceOf(NotionBusyError);
  expect(slept).toEqual([1000, 1000, 1000]);
});

test.each([409, 500, 503, 504])('a %d is tried again after 1, 2 and 4 s', async (status) => {
  const failed = { status };
  const { notion, slept } = client([failed, failed, failed, failed]);

  await expect(notion.getPage(PAGE)).rejects.toBeInstanceOf(NotionUnavailableError);
  expect(slept).toEqual([1000, 2000, 4000]);
});

test('an update that then works succeeds', async () => {
  const { notion } = client([{ status: 502 }, ok]);

  await expect(notion.updatePage(PAGE, {})).resolves.toMatchObject({ pageId: PAGE });
});

test('a create is never sent again', async () => {
  const { notion, sent } = client([{ status: 503 }]);

  await expect(notion.createPage(DS, {})).rejects.toBeInstanceOf(NotionUnavailableError);
  expect(sent).toHaveLength(1);
});

test('no answer for 15 s gives up, aborts and tries a read again', async () => {
  jest.useFakeTimers();
  const { notion, sent } = client(['silence', ok]);

  const read = notion.getPage(PAGE);
  await jest.advanceTimersByTimeAsync(15000);

  await expect(read).resolves.toMatchObject({ inTrash: false });
  expect(sent[0]?.init.signal.aborted).toBe(true);
});

test('no answer to a create is one timeout', async () => {
  jest.useFakeTimers();
  const { notion } = client(['silence']);

  const made = notion.createPage(DS, {}).catch((error: unknown) => error);
  await jest.advanceTimersByTimeAsync(15000);

  expect(await made).toMatchObject({ code: 'timeout', status: null });
});

test.each([401, 403])('a %d means no access', async (status) => {
  const { notion } = client([{ status, body: { code: 'unauthorized' } }]);

  await expect(notion.findDataSources()).rejects.toBeInstanceOf(NoAccessError);
});

test.each([null, '', 'test-key\nsecond', 'test key'])('a key of %j is not sent', async (key) => {
  const { notion, sent } = client([], key);

  await expect(notion.findDataSources()).rejects.toBeInstanceOf(NoAccessError);
  expect(sent).toHaveLength(0);
});

test.each([
  ['a fetch error that quotes it', new TypeError('bad header Bearer test-key')],
  ['an answer that quotes it', { status: 400, body: { code: 'test-key', message: 'test-key' } }],
])('is not in the error after %s', async (_, reply) => {
  const { notion, sent } = client([reply]);

  const error = await notion.updatePage(PAGE, {}).catch((e: unknown) => e);

  expect(error).toBeInstanceOf(Error);
  const shown = `${String(error)} ${JSON.stringify(error)} ${(error as Error).stack}`;
  expect(shown).not.toContain('test-key');
  expect(sent[0]?.url).not.toContain('test-key');
  expect(sent[0]?.init.body).not.toContain('test-key');
});

test('an error carries status, code and path', async () => {
  const { notion } = client([{ status: 400, body: { code: 'validation_error' } }]);

  const error = await notion.updatePage(PAGE, {}).catch((e: unknown) => e);

  expect(error).toBeInstanceOf(NotionRequestError);
  expect(error).toMatchObject({
    status: 400,
    code: 'validation_error',
    path: `/v1/pages/${PAGE}`,
  });
});

test("skewMs is Notion's clock minus the phone's, from the latest Date header", async () => {
  const date = 'Thu, 24 Dec 2026 12:00:00 GMT';
  const { notion } = client([{ ...ok, headers: { date } }, ok]);
  expect(notion.skewMs()).toBe(0);

  await notion.getPage(PAGE);
  await notion.getPage(PAGE);

  expect(notion.skewMs()).toBe(Date.parse(date) - 1000);
});

test('every request refuses redirects and sends no cookies', async () => {
  const { notion, sent } = client([ok, ok, ok]);

  await notion.getPage(PAGE);
  await notion.createPage(DS, {});
  await notion.updatePage(PAGE, {});

  for (const { init } of sent) {
    expect(init).toMatchObject({ redirect: 'error', credentials: 'omit' });
  }
});

test('a redirect, which fetch then throws, is an error and is not followed', async () => {
  const { notion, sent } = client([new TypeError('unexpected redirect')]);

  await expect(notion.updatePage(PAGE, {})).rejects.toBeInstanceOf(NotionOfflineError);
  expect(sent).toHaveLength(1);
});

test('a 529 is waited out like a 429, also for a create', async () => {
  const { notion, slept, sent } = client([{ status: 529, headers: { 'retry-after': '5' } }, ok]);

  await notion.createPage(DS, {});

  expect(slept).toEqual([5000]);
  expect(sent).toHaveLength(2);
});

test('the retry waits grow by up to 30% at random', async () => {
  const failed = { status: 503 };
  const { notion, slept } = client([failed, failed, failed, failed], 'test-key', 1);

  await expect(notion.getPage(PAGE)).rejects.toBeInstanceOf(NotionUnavailableError);
  expect(slept).toEqual([1300, 2600, 5200]);
});

test('one request never waits more than a minute in all', async () => {
  const { notion, slept } = client([busy('40'), busy('40')]);

  await expect(notion.getPage(PAGE)).rejects.toBeInstanceOf(NotionBusyError);
  expect(slept).toEqual([40000]);
});

test('a wait can be cancelled, and nothing is sent before Notion allows it', async () => {
  jest.useFakeTimers();
  const sent: string[] = [];
  const notion = new NotionClient({
    clock: new FakeClock(),
    vault: { get: async () => 'test-key' },
    fetch: async (url) => {
      sent.push(url);
      return { status: 429, headers: { get: () => '50' }, text: async () => '{}' };
    },
  });

  const read = notion.getPage(PAGE).catch((error: unknown) => error);
  await jest.advanceTimersByTimeAsync(1000);
  notion.cancelWaits();

  expect(await read).toBeInstanceOf(NotionBusyError);
  await expect(notion.getPage(PAGE)).rejects.toBeInstanceOf(NotionBusyError);
  expect(sent).toHaveLength(1);
});

test('a clock set back does not lengthen the block', async () => {
  const { notion, clock } = client([busy('120'), ok]);
  await expect(notion.getPage(PAGE)).rejects.toBeInstanceOf(NotionBusyError);

  clock.value = { ...clock.value, ms: -86_400_000 };
  await expect(notion.getPage(PAGE)).rejects.toMatchObject({ until: -86_280_000 });
  clock.value = { ...clock.value, ms: -86_280_000 };

  await expect(notion.getPage(PAGE)).resolves.toMatchObject({ inTrash: false });
});
