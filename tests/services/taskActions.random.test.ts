/**
 * T-27 · Seeded random runs of actions, their reverses and recorded taps, on the real store,
 * compared after every step with a model: tasks, send queue, the day given up and the plan.
 */
import { expect, it } from '@jest/globals';

import { addDays, clockOf, type Day } from '../../src/domain/dates';
import { task } from '../adapters/sqlite/fixtures';
import { action } from '../fakes/fakeNative';
import { Model, MOVED, rowOf } from './randomModel';
import { servicesFixture } from './setup';

const services = servicesFixture();

/** Mulberry32: the same seed gives the same run. */
function random(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number) => Math.floor(next() * n);
  const pick = <T>(list: readonly T[]) => list[int(list.length)] as T;
  return { int, pick };
}

const TITLES = [' Call the bank ', 'Pay rent', '   ', `${'😀'.repeat(199)} tail`, 'x'.repeat(205)];
const titleModel = (text: string) => Array.from(text.trim()).slice(0, 200).join('').trimEnd();

/** One run: the services, the model, and the made-up world they live in. */
async function world(seed: number) {
  const s = await services();
  const model = new Model();
  const ids: string[] = [];
  for (let n = 1; n <= 3; n += 1) {
    const t = task({ id: `seed-${n}`, notionPageId: `page-${n}` });
    await s.store.mutate((tx) => tx.put(t));
    ids.push(t.id);
    model.tasks.set(t.id, rowOf(t));
  }
  const clock = { today: s.clock.value.day, ms: 1000 };
  const count = { added: 100, runs: 0, taps: 0 };
  return { s, model, ids, clock, count, r: random(seed) };
}
type World = Awaited<ReturnType<typeof world>>;

/** Runs one action on both sides and returns the toast text. */
type Step = (w: World, id: string) => Promise<string | null>;

const someDay = ({ r, clock }: World): Day | null =>
  r.pick([...[0, 1, 5, 9].map((n) => addDays(clock.today, n)), null]);
const someTime = ({ r }: World) => r.pick([null, clockOf(9, 30), clockOf(23, 59)]);

const add: Step = async (w) => {
  const title = w.r.pick(TITLES);
  const day = someDay(w);
  const time = someTime(w);
  const { message } = await w.s.actions.add({ title, day, time, deadline: null });
  if (titleModel(title) === '') return null;
  w.count.added += 1;
  const id = `00000000-0000-4000-8000-000000000${w.count.added}`;
  w.ids.push(id);
  w.model.add(id, {
    ...{ title: titleModel(title), notes: '', deadline: null, day, page: null },
    ...{ time: day === null ? null : time },
    ...MOVED,
  });
  const list = [...w.model.tasks.values()].filter(
    (t) => t.day === day && (day !== null || !t.done),
  );
  expect(message).toMatch(new RegExp(`^Added to .+, ranked \\d+ of ${list.length}$`));
  return message;
};

const edit: Step = async (w, id) => {
  const title = w.r.pick(TITLES);
  const notes = w.r.pick(['', ' two\nlines ', '😀'.repeat(2001)]);
  const deadline = w.r.pick([null, addDays(w.clock.today, 3)]);
  const { message } = await w.s.actions.edit(id, { title, notes, deadline });
  if (titleModel(title) === '') return null;
  const cut = Array.from(notes).slice(0, 2000).join('');
  w.model.change(id, { title: titleModel(title), notes: cut, deadline });
  return message;
};

const setDone =
  (done: boolean): Step =>
  async (w, id) => {
    const { message } = await w.s.actions.setDone(id, done);
    if (w.model.tasks.get(id)?.done !== done) {
      w.model.change(id, { done, doneOn: done ? w.clock.today : null });
    }
    return message;
  };

const schedule: Step = async (w, id) => {
  const day = someDay(w) ?? w.clock.today;
  const time = someTime(w);
  const { message } = await w.s.actions.schedule(id, day, time);
  w.model.change(id, { ...MOVED, day, time });
  return message;
};

const backlog: Step = async (w, id) => {
  const { message } = await w.s.actions.toBacklog(id);
  w.model.change(id, { ...MOVED, day: null, time: null });
  return message;
};

const tomorrow: Step = async (w, id) => {
  const { message } = await w.s.actions.toTomorrow(id);
  if (!w.model.tasks.has(id)) return message;
  const day = addDays(w.clock.today, 1);
  w.model.change(id, { ...MOVED, day });
  const total = [...w.model.tasks.values()].filter((t) => t.day === day).length;
  const wanted = total > 5 ? `now has ${total} tasks$` : '^Moved to \\w+day$';
  expect(message).toMatch(new RegExp(wanted));
  return message;
};

const snooze: Step = async (w, id) => {
  const { message } = await w.s.actions.snooze(id);
  if (!w.model.tasks.get(id)?.done) {
    w.model.change(id, { snoozedUntil: w.clock.ms + 3_600_000 });
  }
  return message;
};

const remove: Step = async (w, id) => {
  const { message } = await w.s.actions.remove(id);
  w.model.remove(id);
  return message;
};

const giveUp: Step = async (w) => {
  const { message } = await w.s.actions.callItADay();
  w.model.gaveUpOn = w.clock.today;
  return message;
};

const keepGoing: Step = async (w) => {
  const { message } = await w.s.actions.keepGoing();
  if (w.model.gaveUpOn === w.clock.today) w.model.gaveUpOn = null;
  return message;
};

const DONE = setDone(true);
const UNDONE = setDone(false);
const ON_TASK = [edit, DONE, UNDONE, schedule, backlog, tomorrow, snooze, remove];
const STEPS: Step[] = [add, ...ON_TASK, giveUp, keepGoing];

function tap(w: World, id: string): void {
  w.count.taps += 1;
  const recorded = action({
    id: `tap-${w.count.taps}`,
    seq: w.count.taps,
    kind: w.r.pick(['complete', 'reopen', 'snooze', 'tomorrow'] as const),
    taskId: id,
    at: w.clock.ms,
    tapDay: w.clock.today,
  });
  w.model.taps.push(recorded);
  w.s.native.pending.push(recorded);
}

/** A refused (blank) title runs nothing, so the model's taps are put back for the next action. */
async function act(w: World, step: Step, id: string, label: string): Promise<void> {
  const before = structuredClone({ tasks: w.model.tasks, queue: w.model.queue });
  const taps = w.model.taps;
  w.model.applyTaps();
  const there = w.model.tasks.has(id);
  const message = await step(w, id);
  if (message === null) {
    Object.assign(w.model, before, { taps });
    return;
  }
  w.count.runs += 1;
  if (!there && ON_TASK.includes(step)) expect([label, message]).toEqual([label, 'Deleted']);
  await w.s.sync.reached(w.count.runs);
  await compare(w, label);
}

async function compare({ s, model }: World, label: string): Promise<void> {
  const rows = await s.store.mutate((tx) => tx.all());
  expect([label, new Map(rows.map((t) => [t.id, rowOf(t)]))]).toEqual([label, model.tasks]);
  const outbox = new Map((await s.queued()).map((e) => [e.taskId, e.op]));
  expect([label, outbox]).toEqual([label, model.queue]);
  expect([label, await s.store.setting('gaveUpOn')]).toEqual([label, model.gaveUpOn]);
  const planned = s.native.published.at(-1)?.alarms.filter((a) => a.kind === 'task');
  expect([label, planned?.map((a) => a.id).sort()]).toEqual([label, model.reminders()]);
  expect([label, s.native.pending]).toEqual([label, []]);
}

it.each([1, 2, 3, 27, 1000, 424242])('random run, seed %i, matches the model', async (seed) => {
  const w = await world(seed);

  for (let n = 0; n < 150; n += 1) {
    w.clock.ms += 1000;
    w.s.clock.value = { ms: w.clock.ms, day: w.clock.today, time: clockOf(14, 10) };
    const roll = w.r.int(STEPS.length + 3);
    const id = w.ids[w.r.int(w.ids.length)] as string;
    const step = STEPS[roll];
    if (step) await act(w, step, id, `seed ${seed}, step ${n}, kind ${roll}, ${id}`);
    else if (roll === STEPS.length) w.clock.today = addDays(w.clock.today, 1);
    else tap(w, id);
  }

  expect(w.count.runs).toBeGreaterThan(80);
});
