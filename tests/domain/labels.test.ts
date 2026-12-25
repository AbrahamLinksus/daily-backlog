import { expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

import type { Day } from '../../src/domain/dates';
import { isValidLabel, labelsFor, plainAction, type LabelKind } from '../../src/domain/labels';
import { PUN_MATCHES, type PunMatch } from '../../src/domain/punMatches';
import type { Labels } from '../../src/domain/task';

const NONE: Labels = { done: '', snooze: '', tomorrow: '', pick: '' };
const DEFAULTS: Labels = {
  done: 'Done and dusted',
  snooze: 'Snooze for 1h',
  tomorrow: 'Move to tomorrow',
  pick: 'Pencil it in',
};
const KINDS: LabelKind[] = ['done', 'snooze', 'tomorrow', 'pick'];

const task = (title: string, labels: Partial<Labels> = {}, plainLabels = false) => ({
  title,
  plainLabels,
  labels: { ...NONE, ...labels },
});

/** `PUN` as the prototype itself defines it. */
function prototypeGroups(): PunMatch[] {
  const html = readFileSync(join(__dirname, '../../docs/design/prototype.html'), 'utf8');
  const source = /^const PUN=(\[.*\]);\r?$/m.exec(html)?.[1];
  if (source === undefined) throw new Error('PUN was not found in the prototype');
  return runInNewContext(source) as PunMatch[];
}

const comparable = ([words, ...labels]: PunMatch) => [words.source, words.flags, ...labels];

it('PUN_MATCHES compared with the prototype has the same 17 groups in the same order', () => {
  const groups = prototypeGroups();

  expect(groups).toHaveLength(17);
  expect(PUN_MATCHES.map(comparable)).toEqual(groups.map(comparable));
});

it.each(PUN_MATCHES.map((group) => [group[1], group] as const))(
  'PUN_MATCHES group "%s" passes all label rules',
  (_, [, ...labels]) => {
    expect(KINDS.filter((kind, i) => !isValidLabel(kind, labels[i] ?? ''))).toEqual([]);
  },
);

it.each<[LabelKind, string, boolean]>([
  ['done', 'a'.repeat(21), true],
  ['done', 'a'.repeat(22), false],
  ['done', `  ${'a'.repeat(21)}  `, true],
  ['done', '🎉'.repeat(21), true],
  ['done', '   ', false],
  ['snooze', 'Nap 1h', true],
  ['snooze', 'Nap a while', false],
  ['tomorrow', 'TOMORROW', true],
  ['tomorrow', 'Brace yourself', false],
  ['pick', 'Fill a slot', true],
])('isValidLabel %s "%s" is %s', (kind, text, valid) => {
  expect(isValidLabel(kind, text)).toBe(valid);
});

it('labelsFor a broken tomorrow label shows the default, not the word match', () => {
  const labels = labelsFor(
    task('Book dentist appointment', { done: 'Crowned it', tomorrow: 'Brace yourself' }),
  );

  expect(labels).toEqual({ ...DEFAULTS, done: 'Crowned it' });
});

it('labelsFor four broken approved labels gives all four defaults', () => {
  const own = {
    done: 'a'.repeat(22),
    snooze: 'Nap a while',
    tomorrow: 'Brace yourself',
    pick: 'b'.repeat(22),
  };

  expect(labelsFor(task('Dentist', own))).toEqual(DEFAULTS);
});

it('labelsFor approved labels are trimmed and win over the word match', () => {
  const own = {
    done: ' Tooth done ',
    snooze: 'Gum for 1h',
    tomorrow: 'Molar tomorrow',
    pick: 'Pick',
  };

  expect(labelsFor(task('Dentist', own))).toEqual({ ...own, done: 'Tooth done' });
});

it('labelsFor a task typed in the app uses the word match', () => {
  expect(labelsFor(task('Call the hospital')).done).toBe('Called it');
});

it('labelsFor a title matching two groups takes the first', () => {
  expect(labelsFor(task('Call the dentist')).done).toBe('Crowned it');
});

it('labelsFor blank labels counts them as not approved', () => {
  expect(labelsFor(task('Call mum', { done: '  ' })).done).toBe('Called it');
});

it('labelsFor a title with no match gives the defaults', () => {
  expect(labelsFor(task('Water the plants'))).toEqual(DEFAULTS);
});

it('labelsFor plain labels win over approved labels and word matches', () => {
  const labels = labelsFor(task('Call the hospital', { done: 'Ring done' }, true));

  expect(labels).toEqual({
    done: 'Done',
    snooze: 'Snooze for 1h',
    tomorrow: 'Move to tomorrow',
    pick: 'Pick a day',
  });
});

it('plainAction names the day the task moves to', () => {
  const friday = '2026-12-25' as Day;

  expect(KINDS.map((kind) => plainAction(kind, friday))).toEqual([
    'Done',
    'Remind me in 1h',
    'Move to Friday',
    'Pick a day',
  ]);
});
