/** The change after a gone database, killed between its steps and started again. */
import { expect, it } from '@jest/globals';

import { OldDatabaseGoneError } from '../../../src/domain/errors';
import { SyncService } from '../../../src/services/sync/syncService';
import { connectTo, OTHER, rowsIn } from './connectSetup';
import { caught, KEPT, lose, waiting } from './oldSetup';
import { MINUTE, type Synced } from './syncSetup';

type Method = (...args: unknown[]) => Promise<unknown>;

/**
 * The app dies in the nth call of one method, before or after it did its work. The first instance
 * never hears an answer.
 */
function dieIn(target: object, name: string, { after = false, nth = 1 } = {}) {
  const methods = target as Record<string, Method>;
  const real = (methods[name] as Method).bind(target);
  let calls = 0;
  let reached = (): void => {};
  const died = new Promise<void>((resolve) => (reached = resolve));
  methods[name] = async (...args) => {
    if ((calls += 1) !== nth) return real(...args);
    methods[name] = real;
    if (after) await real(...args);
    reached();
    return new Promise<never>(() => {});
  };
  return died;
}

/** The next start: the owner pastes the key and picks the database again, until it is done. */
async function startAgain(s: Synced) {
  s.later(5 * MINUTE);
  const next = { ...s, sync: new SyncService(s.deps) };
  const first = await connectTo(next, OTHER).catch((error: unknown) => error);
  if (first instanceof OldDatabaseGoneError) await next.sync.choose(OTHER, { keepAll: true });
  s.later(5 * MINUTE);
  await next.sync.syncNow('manual');
}

const POINTS: [string, (s: Synced) => Promise<void>][] = [
  ['the read of the old database', (s) => dieIn(s.notion, 'queryRange')],
  ['before the key is saved', (s) => dieIn(s.vault, 'set')],
  ['after the key is saved', (s) => dieIn(s.vault, 'set', { after: true })],
  ['before the publish', (s) => dieIn(s.publisher, 'publish')],
  ['the first create', (s) => dieIn(s.notion, 'createPage')],
  ['the first create, saved', (s) => dieIn(s.notion, 'createPage', { after: true })],
  ['the fourth create', (s) => dieIn(s.notion, 'createPage', { nth: 4 })],
  ['the fourth create, saved', (s) => dieIn(s.notion, 'createPage', { after: true, nth: 4 })],
  ['the source of a task', (s) => dieIn(s.notion, 'updatePage')],
  ['the source of a task, saved', (s) => dieIn(s.notion, 'updatePage', { after: true })],
];

it.each(POINTS.flatMap(([name, at]) => [false, true].map((off) => [name, off, at] as const)))(
  'killed at %s (disconnected: %s): no task lost, none sent twice',
  async (_name, off, at) => {
    const s = await waiting();
    if (off) await s.sync.disconnect();
    lose(s);
    await s.sync.connect('test-key');
    await caught(s.sync.choose(OTHER));
    const died = at(s);

    void s.sync.choose(OTHER, { keepAll: true });
    await died;
    await startAgain(s);

    expect(rowsIn(s, OTHER.id)).toEqual(KEPT);
    expect(await s.titles()).toEqual(KEPT.filter((title) => !title.startsWith('Old done')));
    expect(await s.queued()).toEqual([]);
  },
);
