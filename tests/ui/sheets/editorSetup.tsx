/** What the pack editor's tests share: one pack held in memory. Each file does its own `jest.mock`. */
import { jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { CREW_SUMMARY, type Art } from '../../../src/domain/packs';
import type { CharacterState } from '../../../src/domain/task';
import { CharacterSheet } from '../../../src/ui/sheets/CharacterSheet';
import { wait } from '../components/support';
import { FakeServices } from '../fakes/fakeServices';
import { draw, fileArt, PACK } from './charactersSetup';

export { PACK };
export const hidden = { includeHiddenElements: true };
export const never = () => new Promise<never>(() => undefined);

/** A chosen pack with a picture for each of `pictures` and a sound for each of `sounds`. */
export function editorServices(
  pictures: CharacterState[] = [],
  sounds: CharacterState[] = [],
): FakeServices {
  const services = new FakeServices();
  const { characters, pickers } = services;
  services.store.settings.selectedPackId = PACK.id;
  characters.list = async () => [CREW_SUMMARY, PACK];
  characters.artFor = (packId, state): Art =>
    packId === PACK.id && pictures.includes(state) ? fileArt : { kind: 'crew', name: state };
  characters.soundFor = (packId, state) => {
    if (packId === CREW_SUMMARY.id) return { kind: 'crew', name: state };
    return sounds.includes(state)
      ? { kind: 'file', path: 'packs/x/sounds/tone.wav', hash: 'tone' }
      : null;
  };
  characters.make = jest.fn(characters.make);
  characters.rename = jest.fn(characters.rename);
  characters.importFile = jest.fn(characters.importFile);
  characters.exportFile = jest.fn(characters.exportFile);
  characters.checkPicture = jest.fn(characters.checkPicture);
  characters.setPicture = jest.fn(characters.setPicture);
  characters.mirror = jest.fn(characters.mirror);
  characters.setSound = jest.fn(characters.setSound);
  characters.removeSound = jest.fn(characters.removeSound);
  characters.playSound = jest.fn(characters.playSound);
  characters.stopSound = jest.fn(characters.stopSound);
  pickers.pickPicture = jest.fn(async () => 'file:///picked.png');
  pickers.pickSound = jest.fn(async () => 'file:///picked.wav');
  pickers.pickPackFile = jest.fn(async () => 'file:///picked.json');
  pickers.pickFolder = jest.fn(async () => 'content://folder');
  return services;
}

export async function open(services: FakeServices = editorServices()) {
  const calls = await draw(<CharacterSheet />, services);
  await wait(500);
  return { services, ...calls };
}

export async function tap(testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await wait(500);
}
