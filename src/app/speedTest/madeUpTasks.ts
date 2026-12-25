/** 5,000 made-up tasks from a fixed seed, with days counted from today. Speed test build only. */
import { addDays, clockOf, type Day, type Now } from '../../domain/dates';
import { notesOf, titleOf } from '../../domain/task';
import type { StoredTask } from '../../ports/store';

export const MADE_UP_COUNT = 5000;
const SEED = 20261225;
/** Ids from made-up data start with zeros (LLD §16); no real id has this prefix. */
const ID_PREFIX = '00000000-5eed-4000-8000-';
const DAY_MS = 86_400_000;

export const isMadeUp = (id: string): boolean => id.startsWith(ID_PREFIX);

const VERBS = ['Water', 'Sort', 'Tidy', 'Check', 'Order', 'Clean', 'Label', 'Fix', 'Pack', 'Paint'];
const THINGS = [
  'the window box',
  'the sock drawer',
  'the spare chairs',
  'the recipe folder',
  'the bike lights',
  'the pantry shelf',
  'the garden gate',
  'the photo album',
  'the tool bag',
  'the winter blankets',
  'the kitchen timer',
  'the recycling bins',
];
/** A basket, a plant, a bicycle, a box, a broom and a light bulb. */
const EMOJI = ['\u{1F9FA}', '\u{1FAB4}', '\u{1F6B2}', '\u{1F4E6}', '\u{1F9F9}', '\u{1F4A1}'];
const MORE = 'and then note what is still missing so that it can be done another time';
const NOTES = [
  'Takes about ten minutes.',
  'The spare one is on the top shelf.',
  'Ask at the counter if it is out of stock.',
  'Do this before it gets dark.\nBring gloves.',
];

/** A number from 0 up to 1; the same seed gives the same run (mulberry32). */
function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

type Random = () => number;

const below = (random: Random, n: number): number => Math.floor(random() * n);
const pick = (random: Random, list: string[]): string => list[below(random, list.length)] ?? '';

/** One in twenty is long, one in ten starts with an emoji. */
function madeUpTitle(random: Random): string {
  let title = `${pick(random, VERBS)} ${pick(random, THINGS)}`;
  if (random() < 0.05) title = `${title}, ${MORE}, ${MORE}, ${MORE}`;
  if (random() < 0.1) title = `${pick(random, EMOJI)} ${title}`;
  return titleOf(title) ?? title;
}

/** Most tasks have none; a few have very long ones. */
function madeUpNotes(random: Random): string {
  const kind = random();
  if (kind < 0.75) return '';
  if (kind < 0.97) return pick(random, NOTES);
  return notesOf(Array.from({ length: 40 }, () => pick(random, NOTES)).join('\n'));
}

type When = Pick<StoredTask, 'day' | 'time' | 'done' | 'doneOn'>;

/** Half of the tasks with a day have a time, in quarter hours from 07:00 to 21:45. */
function onDay(random: Random, day: Day, done: boolean): When {
  const quarter = below(random, 60);
  const time = random() < 0.5 ? clockOf(7 + Math.floor(quarter / 4), (quarter % 4) * 15) : null;
  return { day, time, done, doneOn: done ? day : null };
}

/** 60% done in the last half year, 20% in the backlog, 20% from two weeks ago to two months on. */
function madeUpWhen(random: Random, today: Day): When {
  const kind = random();
  if (kind < 0.6) return onDay(random, addDays(today, -below(random, 180)), true);
  if (kind < 0.8) return { day: null, time: null, done: false, doneOn: null };
  return onDay(random, addDays(today, below(random, 75) - 14), false);
}

function madeUpTask(random: Random, now: Now, index: number): StoredTask {
  const when = madeUpWhen(random, now.day);
  const at = now.ms - (180 + below(random, 180)) * DAY_MS;
  return {
    id: `${ID_PREFIX}${String(index).padStart(12, '0')}`,
    notionPageId: null,
    title: madeUpTitle(random),
    ...when,
    deadline: random() < 0.1 ? addDays(now.day, below(random, 60) - 10) : null,
    notes: madeUpNotes(random),
    source: random() < 0.7 ? 'App' : 'Chat',
    plainLabels: false,
    labels: { done: '', snooze: '', tomorrow: '', pick: '' },
    createdAt: at,
    changedAt: at,
    snoozedUntil: null,
  };
}

export function madeUpTasks(now: Now): StoredTask[] {
  const random = randomFrom(SEED);
  return Array.from({ length: MADE_UP_COUNT }, (_, index) => madeUpTask(random, now, index));
}
