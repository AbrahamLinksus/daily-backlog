/**
 * Notion is not connected yet, so the app is wired with a stand-in. These fail once a real sync is
 * wired in beside it.
 */
import { describe, expect, it } from '@jest/globals';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { noNotionYet } from '../../src/app/noNotion';

const APP = resolve(__dirname, '../../src/app');
const REAL_SYNC = /(from|import\()\s*'[^']*(adapters\/notion|services\/sync)[^']*'/;
const STAND_IN = /(from|import\()\s*'[^']*\/noNotion'/;

/** A real Notion client or sync service is wired in, and the stand-in is still used. */
const standInLeft = (sources: string[]) =>
  sources.some((s) => REAL_SYNC.test(s)) && sources.some((s) => STAND_IN.test(s));

const appSources = () =>
  readdirSync(APP, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.ts'))
    .map((name) => readFileSync(join(APP, name), 'utf8'));

describe('the stand-in', () => {
  it('brings no task and sends nothing', async () => {
    await expect(noNotionYet.restore.beforeRestore('2026-01-01' as never)).resolves.toEqual([]);
    expect(noNotionYet.sender.afterChange()).toBeUndefined();
    expect(noNotionYet.connected()).toBe(true);
  });

  it('is gone once a real sync is wired into the app', () => {
    expect(appSources().some((s) => STAND_IN.test(s))).toBe(true);
    expect(standInLeft(appSources())).toBe(false);
  });

  it.each([
    "import { NotionClient } from '../adapters/notion/notionClient';",
    "import { SyncService } from '../services/sync/syncService';",
    "import { SyncService } from '../services/syncService';",
    "const sync = await import('../services/sync/engine');",
  ])('counts as left beside %s', (wiring) => {
    expect(standInLeft([wiring, "import { noNotionYet } from './noNotion';"])).toBe(true);
    expect(standInLeft([wiring])).toBe(false);
  });
});
