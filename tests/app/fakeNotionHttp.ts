/** Notion's web API in memory, behind the fake `expo/fetch`. */
import { COLUMNS, type Column } from '../../src/domain/sync/mapping';

export const DATABASE = '00000000-0000-4000-8000-00000000d501';
export const OTHER = '00000000-0000-4000-8000-00000000d502';

const EMPTY = { title: [], date: null, checkbox: false, rich_text: [], select: null };

function page(id: string, title: string) {
  const properties = Object.entries(COLUMNS).map(([column, { name, type }]) => {
    const value = (column as Column) === 'title' ? [{ plain_text: title }] : EMPTY[type];
    return [name, { type, [type]: value }];
  });
  const at = '2026-12-24T12:00:00.000Z';
  return {
    id,
    created_time: at,
    last_edited_time: at,
    properties: Object.fromEntries(properties),
  };
}

const list = (results: object[]) => ({ results, has_more: false, next_cursor: null });

const schema = {
  properties: Object.fromEntries(Object.values(COLUMNS).map(({ name, type }) => [name, { type }])),
};

/** `rows`: the titles of each database. A database in `gone` answers 404. */
export function notionHttp() {
  const rows = new Map<string, string[]>([
    [DATABASE, []],
    [OTHER, []],
  ]);
  const gone = new Set<string>();
  let made = 0;
  const pageId = (n: number) => `00000000-0000-4000-8000-0000000000a${n}`;
  const answer = (url: string, method: string, body: string) => {
    const path = new URL(url).pathname;
    const source = /data_sources\/([^/]+)/.exec(path)?.[1] ?? '';
    if (gone.has(source)) return { status: 404, json: { code: 'object_not_found' } };
    if (path === '/v1/search') {
      const sources = [...rows.keys()].map((id) => ({ id, title: [{ plain_text: 'Backlog' }] }));
      return { status: 200, json: list(sources) };
    }
    if (path.endsWith('/query')) {
      const found = (rows.get(source) ?? []).map((title, n) => page(pageId(n), title));
      // Only the range query lists rows; the search for a lost create finds none.
      return { status: 200, json: list(body.includes('"equals":"App"') ? [] : found) };
    }
    if (source) return { status: 200, json: schema };
    made += 1;
    return { status: 200, json: page(pageId(9 - made), 'made') };
  };
  return { rows, gone, answer, made: () => made };
}
