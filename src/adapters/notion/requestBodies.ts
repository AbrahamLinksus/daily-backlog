/** What is sent to Notion: property values and query filters (LLD §5.2, §5.3 B). */
import type { Day } from '../../domain/dates';
import { COLUMNS, type Column, type RemoteFields } from '../../domain/sync/mapping';

/** Notion's limit for the text of one part of a title or rich text value. */
export const PART_MAX = 2000;

/** Counted in UTF-16 units, which is never fewer than characters; a pair is never split. */
export function partsOf(value: string): { type: 'text'; text: { content: string } }[] {
  const parts: string[] = [];
  let part = '';
  for (const character of value) {
    if (part.length + character.length > PART_MAX) {
      parts.push(part);
      part = '';
    }
    part += character;
  }
  if (part !== '') parts.push(part);
  return parts.map((content) => ({ type: 'text', text: { content } }));
}

function propertyOf(column: Column, value: string | boolean | null): unknown {
  const { type } = COLUMNS[column];
  if (type === 'checkbox') return { checkbox: value };
  if (type === 'date') return { date: value === null ? null : { start: value } };
  if (type === 'select') return { select: value === '' ? null : { name: value } };
  return { [type]: partsOf(String(value)) };
}

/** Only the columns given are sent. */
export function propertiesOf(fields: Partial<RemoteFields>): Record<string, unknown> {
  const entries = Object.entries(fields) as [Column, string | boolean | null][];
  return Object.fromEntries(
    entries.map(([column, value]) => [COLUMNS[column].name, propertyOf(column, value)]),
  );
}

/** Without this a query returns only the title. */
export const ALL_COLUMNS_QUERY = Object.values(COLUMNS)
  .map(({ name }) => `filter_properties[]=${encodeURIComponent(name)}`)
  .join('&');

const DONE = COLUMNS.done.name;
const DONE_ON = COLUMNS.doneOn.name;

export function rangeFilter(doneSince: Day, doneBefore?: Day): unknown {
  const since = { property: DONE_ON, date: { on_or_after: doneSince } };
  if (doneBefore !== undefined) {
    const done = { property: DONE, checkbox: { equals: true } };
    return { and: [done, since, { property: DONE_ON, date: { before: doneBefore } }] };
  }
  const undated = [
    { property: DONE, checkbox: { equals: true } },
    { property: DONE_ON, date: { is_empty: true } },
    { timestamp: 'last_edited_time', last_edited_time: { on_or_after: doneSince } },
  ];
  return { or: [{ property: DONE, checkbox: { equals: false } }, since, { and: undated }] };
}

/** Notion cuts creation times to the minute, so the search starts at the minute. */
export function createdFilter(title: string, sinceMs: number): unknown {
  const from = new Date(sinceMs - (sinceMs % 60_000)).toISOString();
  return {
    and: [
      { property: COLUMNS.title.name, title: { equals: title } },
      { property: COLUMNS.source.name, select: { equals: 'App' } },
      { timestamp: 'created_time', created_time: { on_or_after: from } },
    ],
  };
}
