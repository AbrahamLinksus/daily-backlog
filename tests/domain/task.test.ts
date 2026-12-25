/** The limits on a task's words (LLD §1.5). */
import { expect, it } from '@jest/globals';

import { notesOf, textLength, titleOf } from '../../src/domain/task';

it.each([
  ['  Water the plants  ', 'Water the plants'],
  ['   ', null],
  ['', null],
  ['\u200B\u2060 \uFEFF', null],
  ['a'.repeat(200), 'a'.repeat(200)],
  ['a'.repeat(201), 'a'.repeat(200)],
  [`${'a'.repeat(199)} b`, 'a'.repeat(199)],
  ['\u{1F331}'.repeat(201), '\u{1F331}'.repeat(200)],
])('titleOf case %# trims and stops at 200', (text, title) => {
  expect(titleOf(text)).toBe(title);
});

it('notesOf keeps line breaks and stops at 2000', () => {
  expect(notesOf(' a\nb ')).toBe(' a\nb ');
  expect(textLength(notesOf('\u{1F331}'.repeat(2001)))).toBe(2000);
});

it('titleOf of a long run of tabs and line breaks after an invisible character is quick', () => {
  const odd = `\u200B${'\t\n'.repeat(100_000)}`;

  expect(titleOf(`${odd}a`)).toBeNull();
  expect(titleOf(`\u200B${'\t\n'.repeat(30)}a`)).toBe(`\u200B${'\t\n'.repeat(30)}a`);
});
