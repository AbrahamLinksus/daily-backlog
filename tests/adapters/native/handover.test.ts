/**
 * The hand-over between TypeScript and Kotlin. The JSON files under tests/fixtures/shared are read
 * here and by HandoverTest.kt. `UPDATE_FIXTURES=1` rewrites the two that TypeScript produces (then
 * run prettier on them); the other two are Kotlin's words, which HandoverTest.kt holds it to.
 */
import { afterEach, describe, expect, it } from '@jest/globals';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ExpoNativeBridge } from '../../../src/adapters/native/nativeBridge';
import type { NativeModuleApi } from '../../../src/adapters/native/nativeModule';
import { parsePlayed, parseSavedSound, parseStatus } from '../../../src/adapters/native/parse';
import { clockOf, dayOf } from '../../../src/domain/dates';
import { ActionDrain } from '../../../src/services/drain';
import { Publisher } from '../../../src/services/publisher';
import { FakeClock, FakeLogger } from '../../fakes/fakes';
import { packShelf, soundPack } from '../../fakes/fakePacks';
import { openFakeExpo, sandbox, task } from '../sqlite/fixtures';

const SHARED = join(__dirname, '../../fixtures/shared');
const NOON_UTC = Date.UTC(2026, 11, 31, 14, 10);
const HASH = 'c'.repeat(64);
/** A pack of the owner's, as named in publish-after-taps.json. */
const FILE_PACK = '00000000-0000-4000-8000-0000000000f1';
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const readShared = (name: string): unknown => JSON.parse(readFileSync(join(SHARED, name), 'utf8'));

function matchesShared(name: string, sent: string): void {
  if (process.env.UPDATE_FIXTURES === '1') {
    writeFileSync(join(SHARED, name), `${JSON.stringify(JSON.parse(sent), null, 2)}\n`);
  }
  expect(sent).toBe(JSON.stringify(readShared(name)));
}

const day = dayOf(2026, 12, 31);
const TASKS = [
  task({ id: uuid(1), title: 'Water the plants', day, time: clockOf(17, 30), deadline: day }),
  task({
    id: uuid(2),
    title: 'Return the library book',
    day,
    time: clockOf(9, 0),
    labels: { done: 'Back on the shelf', snooze: '', tomorrow: '', pick: '' },
  }),
  task({
    id: uuid(3),
    title: 'Ask the "corner" café about Friday’s bread',
    day,
    time: clockOf(18, 0),
  }),
  task({ id: uuid(4), title: 'Sort the drawer', day, time: null }),
  task({ id: uuid(5), title: 'Make the bed', day, time: null, done: true, doneOn: day }),
  task({ id: uuid(6), title: 'Renew the bus pass', day: null, time: null, deadline: day }),
  task({ id: uuid(7), title: 'Old errand', day: dayOf(2026, 12, 30), time: clockOf(10, 0) }),
  task({ id: uuid(8), title: 'Plan the week', day: dayOf(2027, 1, 2), time: clockOf(10, 0) }),
];

let box: ReturnType<typeof sandbox> | null = null;
afterEach(() => {
  box?.dispose();
  box = null;
});

/** The real publisher and bridge over a module that answers like Kotlin. */
async function app(actionsAnswer: string) {
  box = sandbox(openFakeExpo);
  const store = await box.store();
  await store.mutate(async (tx) => {
    for (const t of TASKS) await tx.put(t);
  });
  const sent: string[] = [];
  const native = {
    readActions: async () => actionsAnswer,
    publish: async (json: string) => {
      sent.push(json);
      return JSON.stringify({ version: 1, result: 'ok' });
    },
  } as unknown as NativeModuleApi;
  const bridge = new ExpoNativeBridge(native);
  const logger = new FakeLogger();
  const clock = new FakeClock();
  clock.value = { ms: NOON_UTC, day, time: clockOf(14, 10) };
  const shelf = packShelf(logger);
  const drain = new ActionDrain({ store, bridge, logger, clock });
  const publisher = new Publisher({
    store,
    drain,
    bridge,
    clock,
    logger,
    packs: shelf.reader,
    connected: () => true,
    reminders: true,
  });
  return { store, publisher, shelf, sent, logger };
}

const NOTHING = JSON.stringify({ version: 1, seq: 0, actions: [] });
const recorded = () => readShared('recorded-actions.json') as { answer: object; armed: string[] };

describe('hand-over to Kotlin', () => {
  it('the publisher still produces exactly publish-payload.json', async () => {
    const a = await app(NOTHING);

    await a.publisher.publish();

    matchesShared('publish-payload.json', a.sent[0] ?? '');
  });

  it('after Kotlin’s recorded taps it produces exactly publish-after-taps.json', async () => {
    const a = await app(JSON.stringify(recorded().answer));
    await a.store.mutate(async (tx) => {
      await tx.setSetting('selectedPackId', FILE_PACK);
      await tx.setSetting('hideNamesOnWidget', true);
    });
    const path = `packs/${FILE_PACK}/sounds/${HASH}.wav`;
    a.shelf.add(soundPack(FILE_PACK, path, HASH));

    await a.publisher.publish();

    matchesShared('publish-after-taps.json', a.sent[0] ?? '');
  });
});

describe('recorded actions from Kotlin', () => {
  it('the recorded actions change the tasks, with the alarm ids Kotlin armed', async () => {
    const a = await app(JSON.stringify(recorded().answer));

    await a.publisher.publish();

    const tasks = new Map((await a.store.all()).map((t) => [t.id, t]));
    expect(tasks.get(uuid(1))).toMatchObject({ day, snoozedUntil: NOON_UTC + 3_600_000 });
    expect(tasks.get(uuid(2))).toMatchObject({ done: true, doneOn: day });
    expect(tasks.get(uuid(3))).toMatchObject({ day: '2027-01-01', time: '18:00' });
    expect(tasks.get(uuid(4))).toMatchObject({ done: false, doneOn: null });
    const published = JSON.parse(a.sent[0] ?? '') as {
      alarms: { id: string }[];
      ackActionIds: string[];
      seenActionSeq: number;
    };
    expect(recorded().armed).toHaveLength(2);
    expect(published.alarms.map((x) => x.id)).toEqual(expect.arrayContaining(recorded().armed));
    expect(published).toMatchObject({ seenActionSeq: 5 });
    expect(published.ackActionIds).toHaveLength(5);
    expect(a.logger.lines.map((l) => l.event)).toEqual(Array(5).fill('action'));
  });
});

describe('other answers from Kotlin', () => {
  it('every other answer Kotlin writes is understood', () => {
    const answers = readShared('native-answers.json') as Record<string, object>;
    const text = (name: string) => JSON.stringify(answers[name]);

    expect(parseStatus(text('status'))).toEqual({
      notifications: true,
      channelOn: false,
      exactAlarms: true,
      batteryUnrestricted: false,
    });
    expect(parseSavedSound(text('saved'))).toMatchObject({ type: 'wav', durationMs: 900 });
    expect(parseSavedSound(text('refused'))).toEqual({ problem: 'too_long' });
    expect(parsePlayed(text('played'))).toEqual({ muted: true });
  });

  it.each(['ok', 'newer_actions', 'older_store'])('the result %s is understood', async (result) => {
    const answers = readShared('native-answers.json') as Record<string, object>;
    const native = {
      publish: async () => JSON.stringify(answers[result]),
    } as unknown as NativeModuleApi;

    expect(await new ExpoNativeBridge(native).publish({} as never)).toEqual({ result });
  });
});
