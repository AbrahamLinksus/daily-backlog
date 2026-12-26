/** The smaller points of the review of T-78. */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { PackUnchangeableError } from '../../../src/domain/errors';
import { wait } from '../components/support';
import { editorServices, hidden, never, open, PACK, tap } from './editorSetup';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

const report = (cutOff: boolean) => ({ cutOff, seeThrough: true, animated: false });
const name = () => screen.getByLabelText('Pack name');
const leaveName = () => fireEvent(name(), 'endEditing');

describe('CharacterSheet without a list', () => {
  it('CharacterSheet still plays The Crew when the packs cannot be read', async () => {
    const services = editorServices();
    services.store.settings.selectedPackId = 'crew';
    services.characters.list = async () => {
      throw new Error('secret detail');
    };

    await open(services);

    expect(screen.getByTestId('sound-play-started')).toBeTruthy();
  });
});

describe('CharacterSheet pictures that are late or gone', () => {
  it('CharacterSheet drops a check that a later choice overtook', async () => {
    const services = editorServices();
    let first: () => void = () => undefined;
    services.characters.checkPicture = () =>
      new Promise((resolve) => (first = () => resolve(report(true))));
    await open(services);
    await tap('picture-started');
    await wait(10_000);
    services.characters.checkPicture = async () => report(false);

    await tap('picture-started');
    first();
    await wait(500);

    expect(screen.queryByText('Part of this picture is cut off')).toBeNull();
    expect(services.characters.setPicture).toHaveBeenCalledTimes(1);
  });

  it('CharacterSheet says nothing about a pack that was just deleted', async () => {
    const services = editorServices();
    services.characters.setPicture = async () => {
      throw new PackUnchangeableError();
    };
    const { toast } = await open(services);

    await tap('picture-started');

    expect(toast).not.toHaveBeenCalled();
  });
});

describe('CharacterSheet the picture question', () => {
  it('CharacterSheet shows a still preview and says the question aloud', async () => {
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const services = editorServices();
    services.characters.checkPicture = async () => report(true);
    await open(services);

    await tap('picture-started');

    const preview = screen.getByTestId('picture-preview', hidden);
    expect(preview.props.autoplay).toBe(false);
    expect(said).toHaveBeenCalledWith('Part of this picture is cut off');
    said.mockRestore();
  });
});

describe('CharacterSheet late results', () => {
  it('CharacterSheet says how an import ended after it has closed', async () => {
    const services = editorServices();
    let answer: () => void = () => undefined;
    services.characters.importFile = () =>
      new Promise((resolve) => {
        const pack = { id: 'p2', name: 'Blocks', origin: 'imported' as const };
        answer = () => resolve({ pack, soundsDropped: 0 });
      });
    const { toast } = await open(services);
    await tap('pack-import');

    await screen.unmount();
    await wait(10_000);
    answer();
    await wait(0);

    expect(toast.mock.calls).toEqual([["That hasn't finished yet."], ['Blocks added']]);
  });

  it('CharacterSheet says nothing of a slow save after it has closed', async () => {
    const services = editorServices(['started']);
    services.characters.exportFile = never;
    const { toast } = await open(services);
    await tap('pack-save');

    await screen.unmount();
    await wait(10_000);

    expect(toast).not.toHaveBeenCalled();
  });
});

describe('CharacterSheet names typed again', () => {
  it('CharacterSheet goes back to the old name before the list is read', async () => {
    const services = editorServices();
    services.characters.rename = jest.fn(never);
    await open(services);

    await fireEvent.changeText(name(), 'Circles');
    await leaveName();
    await fireEvent.changeText(name(), 'Shapes');
    await leaveName();

    expect(services.characters.rename).toHaveBeenLastCalledWith(PACK.id, 'Shapes');
  });

  it('CharacterSheet keeps a name that was not saved and tries it again', async () => {
    const services = editorServices();
    services.characters.rename = jest.fn(async () => {
      throw new Error('secret detail');
    });
    await open(services);
    await fireEvent.changeText(name(), 'Circles');
    await leaveName();
    await wait(0);

    await leaveName();

    expect(name().props.value).toBe('Circles');
    expect(services.characters.rename).toHaveBeenCalledTimes(2);
  });
});

describe('CharacterSheet saving an empty pack', () => {
  it('CharacterSheet asks for a picture or sound before it asks for a folder', async () => {
    const { services, toast } = await open();

    await tap('pack-save');

    expect(toast.mock.calls).toEqual([['Add a picture or sound first']]);
    expect(services.pickers.pickFolder).not.toHaveBeenCalled();
  });
});
