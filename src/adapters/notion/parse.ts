/**
 * Hand-written checks of what Notion answers. A column that is missing or has another type is an
 * error and is never read as empty, which would wipe the value on the phone.
 */
import { parseDay } from '../../domain/dates';
import { MissingColumnError, NotionDataError } from '../../domain/errors';
import {
  COLUMNS,
  type Column,
  type RemoteFields,
  type RemoteTask,
} from '../../domain/sync/mapping';
import type { DataSource, RemotePage } from '../../ports/notion';

type Json = Record<string, unknown>;

const DATE_START = /^(\d{4}-\d{2}-\d{2})(T\d{2}:\d{2}.*)?$/;

const bad = (what: string): never => {
  throw new NotionDataError(`unreadable ${what}`);
};

const object = (value: unknown, what: string): Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Json)
    : bad(what);

const list = (value: unknown, what: string): unknown[] =>
  Array.isArray(value) ? value : bad(what);

const text = (value: unknown, what: string): string =>
  typeof value === 'string' ? value : bad(what);

const flag = (value: unknown, what: string): boolean =>
  typeof value === 'boolean' ? value : bad(what);

const moment = (value: unknown, what: string): number => {
  const ms = Date.parse(text(value, what));
  return Number.isNaN(ms) ? bad(what) : ms;
};

/** The text of a title or rich text value, all its parts joined. */
const joined = (value: unknown, what: string): string =>
  list(value, what)
    .map((part) => text(object(part, what).plain_text, what))
    .join('');

function date(value: unknown, what: string): string | null {
  if (value === null) return null;
  const start = text(object(value, what).start, what);
  const day = DATE_START.exec(start)?.[1];
  return day !== undefined && parseDay(day) !== null ? start : bad(what);
}

const select = (value: unknown, what: string): string =>
  value === null ? '' : text(object(value, what).name, what);

const READERS = { title: joined, rich_text: joined, date, checkbox: flag, select };

/** The raw value of one column, taken from a page's `properties`. */
function valueOf(properties: Json, column: Column): string | boolean | null {
  const { name, type } = COLUMNS[column];
  const found = properties[name];
  if (typeof found !== 'object' || found === null) throw new MissingColumnError(name);
  const property = found as Json;
  if (property.type !== type || property[type] === undefined) throw new MissingColumnError(name);
  return READERS[type](property[type], name);
}

function fieldsOf(properties: Json): RemoteFields {
  const columns = Object.keys(COLUMNS) as Column[];
  const values = columns.map((column) => [column, valueOf(properties, column)]);
  return Object.fromEntries(values) as RemoteFields;
}

export function taskOf(value: unknown): RemoteTask {
  const page = object(value, 'page');
  return {
    pageId: text(page.id, 'page id'),
    createdMs: moment(page.created_time, 'created_time'),
    editedMs: moment(page.last_edited_time, 'last_edited_time'),
    fields: fieldsOf(object(page.properties, 'properties')),
  };
}

/** A row, or null when the page lacks the columns; the caller decides from `dataSourceId`. */
function rowOf(page: Json): RemoteTask | null {
  try {
    return taskOf(page);
  } catch (error) {
    if (error instanceof MissingColumnError) return null;
    throw error;
  }
}

export function pageOf(value: unknown): RemotePage {
  const page = object(value, 'page');
  const parent = object(page.parent, 'parent');
  return {
    row: rowOf(page),
    inTrash: flag(page.in_trash, 'in_trash'),
    dataSourceId:
      parent.type === 'data_source_id' ? text(parent.data_source_id, 'data_source_id') : null,
  };
}

export function schemaOf(value: unknown): Record<string, string> {
  const properties = object(object(value, 'data source').properties, 'properties');
  const types = Object.entries(properties).map(([name, property]) => [
    name,
    text(object(property, 'property').type, 'property type'),
  ]);
  return Object.fromEntries(types) as Record<string, string>;
}

export function dataSourceOf(value: unknown): DataSource {
  const found = object(value, 'data source');
  return { id: text(found.id, 'data source id'), name: joined(found.title, 'data source title') };
}

export interface ListPage {
  results: unknown[];
  /** null after the last page. */
  next: string | null;
  /** false when Notion says it cannot give every row. */
  complete: boolean;
}

export function listOf(value: unknown): ListPage {
  const answer = object(value, 'list');
  const status = answer.request_status;
  const cut = status !== undefined && object(status, 'request_status').type === 'incomplete';
  const more = flag(answer.has_more, 'has_more');
  return {
    results: list(answer.results, 'results'),
    next: more ? text(answer.next_cursor, 'next_cursor') : null,
    complete: !cut,
  };
}
