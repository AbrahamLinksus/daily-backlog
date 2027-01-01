/** The method, path and query string of each call, as Notion documents them for 2026-12-01. */
import { expect, test } from '@jest/globals';

import { dayOf } from '../../../src/domain/dates';
import { client, DS, list, page, PAGE, properties, type Sent } from './answers';

const HOST = 'https://api.notion.com';
const ALL_COLUMNS = [
  'filter_properties=Name',
  'filter_properties=Day',
  'filter_properties=Deadline',
  'filter_properties=Done',
  'filter_properties=Done%20on',
  'filter_properties=Notes',
  'filter_properties=Source',
  'filter_properties=Plain%20labels',
  'filter_properties=Done%20label',
  'filter_properties=Snooze%20label',
  'filter_properties=Tomorrow%20label',
  'filter_properties=Pick%20label',
].join('&');

const callsOf = (sent: Sent[]) => sent.map(({ url, init }) => `${init.method} ${url}`);

test('a query is a POST that names all 12 columns, and is sent again after a failure', async () => {
  const { notion, sent } = client([{ status: 503 }, { body: list([page()]) }]);

  await notion.queryRange(DS, dayOf(2026, 11, 24));

  const query = `POST ${HOST}/v1/data_sources/${DS}/query?${ALL_COLUMNS}`;
  expect(callsOf(sent)).toEqual([query, query]);
});

test('every other call has its documented method and path', async () => {
  const { notion, sent } = client([
    { body: { properties: properties() } },
    { body: list([]) },
    { body: page() },
    { body: page() },
    { body: page() },
  ]);

  await notion.getSchema(DS);
  await notion.findDataSources();
  await notion.createPage(DS, { title: 'New' });
  await notion.updatePage(PAGE, { done: true });
  await notion.getPage(PAGE);

  expect(callsOf(sent)).toEqual([
    `GET ${HOST}/v1/data_sources/${DS}`,
    `POST ${HOST}/v1/search`,
    `POST ${HOST}/v1/pages`,
    `PATCH ${HOST}/v1/pages/${PAGE}`,
    `GET ${HOST}/v1/pages/${PAGE}`,
  ]);
});
