import { expect, test } from '@jest/globals';

import {
  MissingColumnError,
  NoAccessError,
  NotionDataError,
  NotionRequestError,
} from '../../../src/domain/errors';
import { dayOf } from '../../../src/domain/dates';
import { client, DS, list, page, PAGE, properties } from './answers';

const since = dayOf(2026, 11, 24);
const OTHER = '00000000-0000-4000-8000-000000000002';
const schema = (over: Record<string, { type: string } | undefined> = {}) => ({
  properties: { ...properties(), ...over },
});

test('findDataSources answers ids and names from every page', async () => {
  const source = (id: string, name: string) => ({ id, title: [{ plain_text: name }] });
  const { notion, sent, bodyOf } = client([
    { body: list([source(DS, 'Backlog')], 'c1') },
    { body: list([source(PAGE, 'Other')]) },
  ]);

  const found = await notion.findDataSources();

  expect(found).toEqual([
    { id: DS, name: 'Backlog' },
    { id: PAGE, name: 'Other' },
  ]);
  expect(sent[0]?.url).toBe('https://api.notion.com/v1/search');
  expect(sent[0]?.init.method).toBe('POST');
  expect(bodyOf(1)).toMatchObject({ start_cursor: 'c1', page_size: 100 });
});

test('getSchema answers column types', async () => {
  const { notion, sent } = client([{ body: schema() }]);

  const types = await notion.getSchema(DS);

  expect(types).toMatchObject({ Name: 'title', 'Done on': 'date' });
  expect(sent[0]?.url).toBe(`https://api.notion.com/v1/data_sources/${DS}`);
  expect(sent[0]?.init.headers).toMatchObject({
    Authorization: 'Bearer test-key',
    'Notion-Version': '2026-12-01',
  });
});

test('queryRange reads every column of every page of results', async () => {
  const { notion, sent, bodyOf } = client([
    { body: list([page()], 'c1') },
    { body: list([page({ id: OTHER })]) },
  ]);

  const answer = await notion.queryRange(DS, since);

  expect(answer.complete).toBe(true);
  expect(answer.rows).toHaveLength(2);
  expect(answer.rows[0]).toEqual({
    pageId: PAGE,
    createdMs: Date.parse('2026-12-20T08:00:00Z'),
    editedMs: Date.parse('2026-12-23T10:15:00Z'),
    fields: {
      title: 'Made-up task',
      day: '2026-12-24T09:30:00.000+01:00',
      deadline: null,
      done: false,
      doneOn: null,
      notes: '',
      source: 'Chat',
      plainLabels: true,
      doneLabel: 'Done it',
      snoozeLabel: '',
      tomorrowLabel: '',
      pickLabel: '',
    },
  });
  expect(sent[0]?.init.method).toBe('PATCH');
  expect(sent[0]?.url).toContain(`/v1/data_sources/${DS}/query?filter_properties[]=Name&`);
  expect(sent[0]?.url.split('filter_properties[]=')).toHaveLength(13);
  expect(bodyOf(0)).toHaveProperty('filter.or');
  expect(bodyOf(1)).toMatchObject({ start_cursor: 'c1' });
  expect(bodyOf(0)).toMatchObject({
    sorts: [{ timestamp: 'created_time', direction: 'ascending' }],
  });
});

test('a row that comes on two pages of results is answered once, as it came last', async () => {
  const later = page({ last_edited_time: '2026-12-24T09:00:00.000Z' });
  const replies = () => [
    { body: list([page(), page({ id: OTHER })], 'c1') },
    { body: list([later]) },
  ];

  const range = await client(replies()).notion.queryRange(DS, since);
  const created = await client(replies()).notion.findCreated(DS, 'Made-up task', 0);

  for (const rows of [range.rows, created]) {
    expect(rows.map(({ pageId }) => pageId)).toEqual([PAGE, OTHER]);
    expect(rows[0]?.editedMs).toBe(Date.parse('2026-12-24T09:00:00Z'));
  }
});

test('queryRange with an end asks only for rows done before it', async () => {
  const { notion, bodyOf } = client([{ body: list([]) }]);

  await notion.queryRange(DS, since, dayOf(2026, 12, 1));

  expect(bodyOf(0)).toMatchObject({
    filter: { and: [{}, {}, { property: 'Done on', date: { before: '2026-12-01' } }] },
  });
});

test('findCreated searches by title, Source App and the minute of the time', async () => {
  const { notion, bodyOf } = client([{ body: list([page()]) }]);

  const rows = await notion.findCreated(DS, 'Made-up task', Date.parse('2026-12-24T10:00:59Z'));

  expect(rows).toHaveLength(1);
  expect(bodyOf(0)).toMatchObject({
    filter: {
      and: [
        { title: { equals: 'Made-up task' } },
        { select: { equals: 'App' } },
        { created_time: { on_or_after: '2026-12-24T10:00:00.000Z' } },
      ],
    },
  });
});

test('getPage answers the row, the trash flag and the data source', async () => {
  const { notion } = client([{ body: page({ in_trash: true }) }]);

  const found = await notion.getPage(PAGE);

  expect(found).toMatchObject({ inTrash: true, dataSourceId: DS, row: { pageId: PAGE } });
});

test('getPage of a page moved elsewhere has no row instead of empty values', async () => {
  const moved = page({ parent: { type: 'page_id' }, properties: {} });
  const { notion } = client([{ body: moved }]);

  const found = await notion.getPage(PAGE);

  expect(found).toEqual({ row: null, inTrash: false, dataSourceId: null });
});

test('getPage answers not_found for a 404', async () => {
  const { notion } = client([{ status: 404, body: { code: 'object_not_found' } }]);

  expect(await notion.getPage(PAGE)).toBe('not_found');
});

test('createPage sends only the given columns', async () => {
  const { notion, bodyOf } = client([{ body: page() }]);

  await notion.createPage(DS, { title: 'New', day: null, done: false, source: 'App' });

  expect(bodyOf(0)).toEqual({
    parent: { type: 'data_source_id', data_source_id: DS },
    properties: {
      Name: { title: [{ type: 'text', text: { content: 'New' } }] },
      Day: { date: null },
      Done: { checkbox: false },
      Source: { select: { name: 'App' } },
    },
  });
});

test('updatePage sends dates, empty values and the trash flag', async () => {
  const { notion, sent, bodyOf } = client([{ body: page({ in_trash: true }) }]);

  await notion.updatePage(PAGE, { deadline: '2026-12-31', notes: '', source: '' }, true);

  expect(sent[0]?.url).toBe(`https://api.notion.com/v1/pages/${PAGE}`);
  expect(bodyOf(0)).toEqual({
    in_trash: true,
    properties: {
      Deadline: { date: { start: '2026-12-31' } },
      Notes: { rich_text: [] },
      Source: { select: null },
    },
  });
});

test('long text is split into parts of at most 2000, never inside a character', async () => {
  const { notion, bodyOf } = client([{ body: page() }]);
  const long = `${'a'.repeat(1999)}\u{1F600}${'b'.repeat(2500)}`;

  await notion.updatePage(PAGE, { notes: long });

  const body = bodyOf(0) as {
    properties: { Notes: { rich_text: { text: { content: string } }[] } };
  };
  const parts = body.properties.Notes.rich_text.map((item) => item.text.content);
  expect(parts.map((item) => item.length)).toEqual([1999, 2000, 502]);
  expect(parts.join('')).toBe(long);
});

const withColumn = (name: string, value: Record<string, unknown> | undefined) => {
  const all: Record<string, unknown> = properties();
  all[name] = value;
  return page({ properties: all });
};

test.each([
  ['Notes', undefined],
  ['Day', { type: 'rich_text', rich_text: [] }],
  ['Done', { type: 'checkbox' }],
])('a row with a bad %s column raises an error that names it', async (name, value) => {
  const { notion } = client([{ body: list([withColumn(name, value)]) }]);

  const read = notion.queryRange(DS, since);

  await expect(read).rejects.toEqual(new MissingColumnError(name));
});

test('a refused query names the renamed column', async () => {
  const { notion } = client([{ status: 400 }, { body: schema({ Notes: undefined }) }]);

  await expect(notion.queryRange(DS, since)).rejects.toEqual(new MissingColumnError('Notes'));
});

test('a refused create names the column with another type', async () => {
  const { notion } = client([{ status: 400 }, { body: schema({ Done: { type: 'rich_text' } }) }]);

  await expect(notion.createPage(DS, {})).rejects.toEqual(new MissingColumnError('Done'));
});

test('a 400 with all columns in place stays a 400', async () => {
  const { notion } = client([{ status: 400 }, { body: schema() }]);

  await expect(notion.queryRange(DS, since)).rejects.toBeInstanceOf(NotionRequestError);
});

test.each([
  ['not JSON', '<html>'],
  ['no results', { has_more: false }],
  ['a row that is not a page', list([7])],
  ['a date that is no day', list([page({ properties: badDay() })])],
  ['a bad edit time', list([page({ last_edited_time: 'soon' })])],
  ['more rows but no cursor', { results: [], has_more: true, next_cursor: null }],
])('%s raises NotionDataError', async (_, body) => {
  const { notion } = client([{ body }]);

  await expect(notion.queryRange(DS, since)).rejects.toBeInstanceOf(NotionDataError);
});

test.each([
  ['a refused cursor', [{ body: list([page()], 'c1') }, { status: 400 }]],
  ['a repeated cursor', [{ body: list([], 'c1') }, { body: list([page()], 'c1') }]],
  ['a cut result', [{ body: { ...list([page()]), request_status: { type: 'incomplete' } } }]],
])('%s leaves the read incomplete', async (_, replies) => {
  const { notion } = client(replies);

  const answer = await notion.queryRange(DS, since);

  expect(answer).toMatchObject({ complete: false, rows: [{ pageId: PAGE }] });
});

test('an incomplete search for a create is an error, not "not found"', async () => {
  const cut = { ...list([]), request_status: { type: 'incomplete' } };
  const { notion } = client([{ body: cut }]);

  await expect(notion.findCreated(DS, 'x', 0)).rejects.toBeInstanceOf(NotionDataError);
});

test('a 404 on the database means no access', async () => {
  const { notion } = client([{ status: 404 }]);

  await expect(notion.getSchema(DS)).rejects.toBeInstanceOf(NoAccessError);
});

function badDay() {
  return { ...properties(), Day: { type: 'date', date: { start: '2026-13-40' } } };
}
