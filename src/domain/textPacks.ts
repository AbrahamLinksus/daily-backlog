/**
 * Words of the character packs: the pack list, the pack editor, its sounds and pictures, and
 * deleting a pack. Beside text.ts, which has no room left under the 300 lines of a file. Why a
 * sound was refused is `soundProblemText` there.
 */
import type { CharacterState } from './task';
import { soundProblemText } from './text';

const STATES: Record<CharacterState, { name: string; when: string }> = {
  nothing_done: { name: 'Nothing done', when: '0 tasks' },
  started: { name: 'Started', when: 'Under half' },
  over_halfway: { name: 'Over halfway', when: 'Half or more' },
  nearly_there: { name: 'Nearly there', when: 'One left' },
  all_done: { name: 'All done', when: 'Every task' },
  given_up: { name: 'Given up', when: 'Called it a day' },
};

export const packText = {
  make: 'Make a pack',
  import: 'Import a pack',
  /** The name of a pack just made. A second one is "My pack 2". */
  newName: 'My pack',
  nameField: 'Pack name',
  crewNote: 'The Crew is built in. Make or import a pack to use other characters.',
  made: 'Pack made. Add its pictures',
  added: (name: string) => `${name} added`,
  notAPack: "That file isn't a character pack",
  /** After an import that left out damaged or over-limit sounds. */
  soundsDropped: (count: number) => `${count} ${count === 1 ? 'sound' : 'sounds'} couldn't be used`,
  saveAsFile: 'Save pack as a file',
  saved: 'Pack saved',
  /** Saving has not answered yet, as with a cloud folder that hangs. It goes on. */
  saveSlow: "The pack hasn't been saved yet.",
  /** A pack with no picture and no sound is not saved as a file. */
  nothingToSave: 'Add a picture or sound first',
  /** A picture or sound that would take the pack over its size limit. */
  full: soundProblemText.pack_full,
  delete: 'Delete pack',
  deleteTitle: 'Delete this pack?',
  deleteBody: (name: string) =>
    `“${name}” and its pictures and sounds will be removed from this phone.`,
  deleteConfirm: 'Delete',
  deleted: (name: string) => `${name} deleted`,

  /** The six rows of the editor. */
  states: STATES,
  usingCrew: 'Using The Crew',
  addPicture: 'Add',
  changePicture: 'Change',
  mirror: 'Mirror',
  addSound: 'Add sound',
  play: 'Play',
  replace: 'Replace',
  remove: 'Remove',
  /** The row buttons as read aloud. `state` is a name from `states`. */
  spoken: {
    addPicture: (state: string) => `Add picture for ${state}`,
    changePicture: (state: string) => `Change picture for ${state}`,
    mirror: (state: string) => `Mirror picture for ${state}`,
    addSound: (state: string) => `Add sound for ${state}`,
    play: (state: string) => `Play sound for ${state}`,
    replace: (state: string) => `Replace sound for ${state}`,
    remove: (state: string) => `Remove sound for ${state}`,
  },

  /** Play, while the phone is on silent or vibrate or the notification volume is 0. */
  silent: 'Your phone is on silent.',
  cutOff: 'Part of this picture is cut off',
  noSeeThrough: 'This picture has no see-through background, so it shows as a rectangle.',
  badPicture: "That picture can't be used. Choose another.",
  keepPicture: 'Keep it',
  chooseAnother: 'Choose another',
  /** The two answers about a picture as read aloud. `state` is a name from `states`. */
  spokenChoice: {
    keep: (state: string) => `Keep this picture for ${state}`,
    another: (state: string) => `Choose another picture for ${state}`,
  },
  /** A change, import or delete that has not answered yet. It goes on. */
  slow: "That hasn't finished yet.",
};
