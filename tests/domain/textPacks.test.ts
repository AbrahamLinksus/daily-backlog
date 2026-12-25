import { describe, expect, it } from '@jest/globals';

import { soundProblemText } from '../../src/domain/text';
import { packText } from '../../src/domain/textPacks';

it.each([
  [1, "1 sound couldn't be used"],
  [2, "2 sounds couldn't be used"],
])('an import that drops %i sounds says "%s"', (count, words) => {
  expect(packText.soundsDropped(count)).toBe(words);
});

it('every sound problem has the words of SPEC F-12 and LLD §8.7', () => {
  expect(soundProblemText).toEqual({
    too_large: 'That file is too large. Choose one under 2 MB.',
    not_audio: "That sound can't be played. Choose another.",
    too_long: 'That sound is too long. Choose one of 10 seconds or less.',
    pack_full: 'This pack is full. Remove a picture or sound first.',
  });
});

it('the messages the documents word are kept word for word', () => {
  expect(packText.notAPack).toBe("That file isn't a character pack");
  expect(packText.silent).toBe('Your phone is on silent.');
  expect(packText.cutOff).toBe('Part of this picture is cut off');
  expect(packText.newName).toBe('My pack');
});

it('deleting a pack names it and says its pictures and sounds go', () => {
  expect(packText.deleteBody('My pack 2')).toBe(
    '“My pack 2” and its pictures and sounds will be removed from this phone.',
  );
  expect(packText.added('My pack 2')).toBe('My pack 2 added');
  expect(packText.deleted('My pack 2')).toBe('My pack 2 deleted');
});

it('a picture that is refused or cannot be saved says what to do', () => {
  expect(packText.badPicture).toBe("That picture can't be used. Choose another.");
  expect(packText.nothingToSave).toBe('Add a picture or sound first');
  expect(packText.full).toBe('This pack is full. Remove a picture or sound first.');
});

describe('the states of the pack editor', () => {
  it('are named as SPEC F-6 names them', () => {
    expect(Object.values(packText.states).map((s) => s.name)).toEqual([
      'Nothing done',
      'Started',
      'Over halfway',
      'Nearly there',
      'All done',
      'Given up',
    ]);
  });

  it('have buttons that say their state when read aloud', () => {
    const state = packText.states.nearly_there.name;

    const spoken = Object.values(packText.spoken).map((say) => say(state));

    expect(spoken).toEqual([
      'Add picture for Nearly there',
      'Change picture for Nearly there',
      'Mirror picture for Nearly there',
      'Add sound for Nearly there',
      'Play sound for Nearly there',
      'Replace sound for Nearly there',
      'Remove sound for Nearly there',
    ]);
  });
});
