/** Making, importing, renaming and saving packs (US-28, F-12). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import {
  NothingToSaveError,
  NotAPackError,
  PackUnchangeableError,
} from '../../../src/domain/errors';
import { wait } from '../components/support';
import { editorServices, never, open, PACK, tap } from './editorSetup';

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

const imported = (soundsDropped: number) => async () => ({
  pack: { id: 'p2', name: 'Blocks', origin: 'imported' as const },
  soundsDropped,
});

async function typeName(name: string) {
  await fireEvent.changeText(screen.getByLabelText('Pack name'), name);
}
const leaveName = () => fireEvent(screen.getByLabelText('Pack name'), 'endEditing');

describe('CharacterSheet making and importing', () => {
  it('CharacterSheet makes a pack and says so', async () => {
    const { services, toast } = await open();

    await tap('pack-make');

    expect(services.characters.make).toHaveBeenCalledTimes(1);
    expect(toast.mock.calls).toEqual([['Pack made. Add its pictures']]);
  });

  it('CharacterSheet imports the chosen file and names the pack added', async () => {
    const services = editorServices();
    services.characters.importFile = jest.fn(imported(0));
    const { toast } = await open(services);

    await tap('pack-import');

    expect(services.characters.importFile).toHaveBeenCalledWith('file:///picked.json');
    expect(toast.mock.calls).toEqual([['Blocks added']]);
  });

  it('CharacterSheet says how many sounds an import left out', async () => {
    const services = editorServices();
    services.characters.importFile = jest.fn(imported(2));
    const { toast } = await open(services);

    await tap('pack-import');

    expect(toast.mock.calls).toEqual([["Blocks added. 2 sounds couldn't be used"]]);
  });
});

describe('CharacterSheet import that fails', () => {
  it('CharacterSheet says that a file is no pack', async () => {
    const services = editorServices();
    services.characters.importFile = async () => {
      throw new NotAPackError();
    };
    const { toast } = await open(services);

    await tap('pack-import');

    expect(toast.mock.calls).toEqual([["That file isn't a character pack"]]);
  });
});

describe('CharacterSheet import that ends oddly', () => {
  it('CharacterSheet does nothing when the file picker is closed', async () => {
    const services = editorServices();
    services.pickers.pickPackFile = async () => null;
    const { toast } = await open(services);

    await tap('pack-import');

    expect(services.characters.importFile).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it('CharacterSheet frees Import when it does not answer, and still shows the result', async () => {
    const services = editorServices();
    let answer: () => void = () => undefined;
    services.characters.importFile = () =>
      new Promise((resolve) => (answer = () => void imported(0)().then(resolve)));
    const { toast } = await open(services);

    await tap('pack-import');
    await wait(10_000);

    expect(toast.mock.calls).toEqual([["That hasn't finished yet."]]);
    expect(screen.getByTestId('pack-import').props.accessibilityState.disabled).toBe(false);
    answer();
    await wait(0);
    expect(toast.mock.calls.at(-1)).toEqual(['Blocks added']);
  });
});

describe('CharacterSheet pack name', () => {
  it('CharacterSheet renames the pack when the field is left', async () => {
    const { services } = await open();

    await typeName('Circles');
    await leaveName();
    await wait(0);

    expect(services.characters.rename).toHaveBeenCalledWith(PACK.id, 'Circles');
    expect(screen.getByLabelText('Pack name').props.value).toBe('Shapes');
  });

  it('CharacterSheet keeps the old name for a blank one', async () => {
    const { services } = await open();

    await typeName('  ');
    await leaveName();
    await wait(0);

    expect(services.characters.rename).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Pack name').props.value).toBe('Shapes');
  });
});

describe('CharacterSheet pack name as the sheet closes', () => {
  it('CharacterSheet renames a pack whose name is typed when the sheet closes', async () => {
    const { services } = await open();

    await typeName('Circles');
    await screen.unmount();

    expect(services.characters.rename).toHaveBeenCalledWith(PACK.id, 'Circles');
  });

  it('CharacterSheet says nothing when the typed name is of a deleted pack', async () => {
    const services = editorServices();
    services.characters.rename = async () => {
      throw new PackUnchangeableError();
    };
    const { toast } = await open(services);

    await typeName('Circles');
    await screen.unmount();
    await wait(0);

    expect(toast).not.toHaveBeenCalled();
  });

  it('CharacterSheet says that a name was not saved', async () => {
    const services = editorServices();
    services.characters.rename = async () => {
      throw new Error('secret detail');
    };
    const { toast } = await open(services);

    await typeName('Circles');
    await leaveName();
    await wait(0);

    expect(toast.mock.calls).toEqual([["That didn't save. Try again."]]);
    expect(screen.getByLabelText('Pack name').props.value).toBe('Circles');
  });
});

describe('CharacterSheet saving as a file', () => {
  it('CharacterSheet saves the pack into the chosen folder', async () => {
    const { services, toast } = await open(editorServices(['started']));

    await tap('pack-save');

    expect(services.characters.exportFile).toHaveBeenCalledWith(PACK.id, 'content://folder');
    expect(toast.mock.calls).toEqual([['Pack saved']]);
  });

  it('CharacterSheet saves a typed name before the file', async () => {
    const { services } = await open(editorServices(['started']));

    await typeName('Circles');
    await tap('pack-save');

    expect(services.characters.rename).toHaveBeenCalledWith(PACK.id, 'Circles');
  });
});

describe('CharacterSheet save that fails', () => {
  it('CharacterSheet asks for a picture or sound before saving an empty pack', async () => {
    const services = editorServices(['started']);
    services.characters.exportFile = async () => {
      throw new NothingToSaveError();
    };
    const { toast } = await open(services);

    await tap('pack-save');

    expect(toast.mock.calls).toEqual([['Add a picture or sound first']]);
  });
});

describe('CharacterSheet slow save', () => {
  it('CharacterSheet starts one save only, says it is slow and shows its result', async () => {
    const services = editorServices(['started']);
    let answer: (name: string) => void = () => undefined;
    services.characters.exportFile = jest.fn(
      () => new Promise<string>((resolve) => (answer = resolve)),
    );
    const { toast } = await open(services);

    await tap('pack-save');
    await tap('pack-save');
    await wait(10_000);

    expect(toast.mock.calls).toEqual([["The pack hasn't been saved yet."]]);
    await tap('pack-save');
    expect(services.characters.exportFile).toHaveBeenCalledTimes(1);
    expect(services.pickers.pickFolder).toHaveBeenCalledTimes(1);
    answer('shapes.pack.json');
    await wait(0);
    expect(toast.mock.calls.at(-1)).toEqual(['Pack saved']);
    await tap('pack-save');
    expect(services.characters.exportFile).toHaveBeenCalledTimes(2);
  });
});

describe('CharacterSheet save that hangs', () => {
  it('CharacterSheet shows nothing of a late save once it is closed', async () => {
    const services = editorServices(['started']);
    let answer: (name: string) => void = () => undefined;
    services.characters.exportFile = () => new Promise<string>((resolve) => (answer = resolve));
    const { toast } = await open(services);
    await tap('pack-save');
    await wait(10_000);
    toast.mockClear();

    await screen.unmount();
    answer('shapes.pack.json');
    await wait(0);

    expect(toast).not.toHaveBeenCalled();
  });

  it('CharacterSheet does not block for good when a save hangs', async () => {
    const services = editorServices(['started']);
    services.characters.exportFile = never;
    await open(services);

    await tap('pack-save');
    await wait(10_000);

    expect(screen.getByTestId('pack-save').props.accessibilityState.disabled).toBe(false);
  });
});

describe('CharacterSheet The Crew and delete', () => {
  it('CharacterSheet shows The Crew without a name, save or delete', async () => {
    const services = editorServices();
    services.store.settings.selectedPackId = 'crew';
    await open(services);

    expect(
      screen.getByText('The Crew is built in. Make or import a pack to use other characters.'),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Pack name')).toBeNull();
    expect(screen.queryByTestId('pack-save')).toBeNull();
    expect(screen.queryByTestId('pack-delete')).toBeNull();
    expect(screen.queryByTestId(/^(picture|mirror|sound-add|sound-remove)-/)).toBeNull();
    expect(screen.getAllByTestId(/^sound-play-[a-z_]+$/)).toHaveLength(6);
  });

  it('CharacterSheet asks before it deletes', async () => {
    const { replace } = await open();

    await tap('pack-delete');

    expect(replace).toHaveBeenCalledWith({ k: 'deletePack', id: PACK.id });
  });
});
