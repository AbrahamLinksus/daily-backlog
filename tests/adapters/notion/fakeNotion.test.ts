import { expect, test } from '@jest/globals';

import { dayOf } from '../../../src/domain/dates';
import { FAKE_SOURCE, FakeNotion, type Failure } from '../../fakes/FakeNotion';

const since = dayOf(2026, 11, 24);
const read = (notion: FakeNotion) => notion.queryRange(FAKE_SOURCE, since);

test.each<[Failure, string, number | null]>([
  ['wrong_key', 'NoAccessError', 401],
  ['no_access', 'NoAccessError', 404],
  ['offline', 'NotionOfflineError', null],
  ['timeout', 'NotionUnavailableError', null],
  ['server_error', 'NotionUnavailableError', 503],
  ['bad_request', 'NotionRequestError', 400],
  ['bad_answer', 'NotionDataError', null],
])('fails once with %s', async (failure, name, status) => {
  const notion = new FakeNotion();
  notion.fail(failure);

  await expect(read(notion)).rejects.toMatchObject({ name, status });
  await expect(read(notion)).resolves.toMatchObject({ complete: true });
});

test('answers 429 with the wait', async () => {
  const notion = new FakeNotion();
  notion.busy(120);

  await expect(read(notion)).rejects.toMatchObject({ until: notion.nowMs + 120_000 });
});

test('saves a create and then answers 503', async () => {
  const notion = new FakeNotion();
  notion.loseNextCreate();

  const made = notion.createPage(FAKE_SOURCE, { title: 'Made-up', source: 'App' });

  await expect(made).rejects.toMatchObject({ status: 503 });
  expect(await notion.findCreated(FAKE_SOURCE, 'Made-up', notion.nowMs)).toHaveLength(1);
});

test('cuts edit times to the minute, and trashes and hides pages', async () => {
  const notion = new FakeNotion();
  const { pageId, editedMs } = notion.seed({ title: 'Made-up' });
  await notion.updatePage(pageId, { done: true }, true);

  expect(editedMs % 60_000).toBe(0);
  expect(await notion.getPage(pageId)).toMatchObject({ inTrash: true });
  expect((await read(notion)).rows).toEqual([]);
  notion.hidden.add(pageId);
  expect(await notion.getPage(pageId)).toBe('not_found');
  await expect(notion.updatePage(pageId, {})).rejects.toMatchObject({ status: 404 });
});

test('a renamed column is named, never read as empty', async () => {
  const notion = new FakeNotion();
  const { pageId } = notion.seed({ notes: 'keep me' });
  notion.renameColumn('Notes', 'Details');

  await expect(read(notion)).rejects.toMatchObject({ column: 'Notes' });
  await expect(notion.updatePage(pageId, { notes: '' })).rejects.toMatchObject({ status: 400 });
  await expect(notion.createPage(FAKE_SOURCE, {})).rejects.toMatchObject({ column: 'Notes' });
  expect(await notion.getPage(pageId)).toMatchObject({ row: null });
  expect(await notion.getSchema(FAKE_SOURCE)).toHaveProperty('Details');
});

test('can answer empty and incomplete reads', async () => {
  const notion = new FakeNotion();
  notion.seed({ title: 'Made-up' });
  notion.empty = true;
  notion.incomplete = true;

  expect(await read(notion)).toEqual({ rows: [], complete: false });
  expect(await notion.findDataSources()).toEqual([]);
  await expect(notion.findCreated(FAKE_SOURCE, 'Made-up', 0)).rejects.toMatchObject({
    name: 'NotionDataError',
  });
});

test('keeps to the range of days', async () => {
  const notion = new FakeNotion();
  notion.seed({ done: true, doneOn: '2026-11-01' });
  notion.seed({ done: true, doneOn: '2026-12-01' });
  notion.seed({ done: true });
  notion.seed({});

  expect((await read(notion)).rows).toHaveLength(3);
  const older = await notion.queryRange(FAKE_SOURCE, dayOf(2026, 10, 1), since);
  expect(older.rows.map(({ fields }) => fields.doneOn)).toEqual(['2026-11-01']);
});
