/** The six states of the editor: their pictures and sounds (US-14, US-29). */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import {
  PackFullError,
  PictureRejectedError,
  SoundRejectedError,
} from '../../../src/domain/errors';
import { wait } from '../components/support';
import { editorServices, hidden, open, PACK, tap } from './editorSetup';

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

const label = (id: string) => screen.getByTestId(id).props.accessibilityLabel;
const report = (cutOff: boolean, seeThrough: boolean) => async () => ({
  cutOff,
  seeThrough,
  animated: false,
});

describe('CharacterSheet state rows', () => {
  it('CharacterSheet offers Add and Add sound for an empty state', async () => {
    await open();

    expect(label('picture-started')).toBe('Add picture for Started');
    expect(label('sound-add-started')).toBe('Add sound for Started');
    expect(screen.queryByTestId('mirror-started')).toBeNull();
    expect(screen.queryByTestId('sound-play-started')).toBeNull();
    expect(screen.getAllByText('Using The Crew')).toHaveLength(6);
  });

  it('CharacterSheet offers Change, Mirror, Play, Replace and Remove', async () => {
    await open(editorServices(['started'], ['started']));

    expect(label('picture-started')).toBe('Change picture for Started');
    expect(label('mirror-started')).toBe('Mirror picture for Started');
    expect(label('sound-play-started')).toBe('Play sound for Started');
    expect(label('sound-replace-started')).toBe('Replace sound for Started');
    expect(label('sound-remove-started')).toBe('Remove sound for Started');
    expect(screen.queryByTestId('sound-add-started')).toBeNull();
    expect(screen.getByText('Under half')).toBeTruthy();
  });

  it('CharacterSheet mirrors and removes through the service', async () => {
    const { services } = await open(editorServices(['started'], ['started']));

    await tap('mirror-started');
    await tap('sound-remove-started');

    expect(services.characters.mirror).toHaveBeenCalledWith(PACK.id, 'started');
    expect(services.characters.removeSound).toHaveBeenCalledWith(PACK.id, 'started');
  });
});

describe('CharacterSheet pictures', () => {
  it('CharacterSheet sets a good picture at once', async () => {
    const { services, toast } = await open();

    await tap('picture-started');

    expect(services.characters.setPicture).toHaveBeenCalledWith(
      PACK.id,
      'started',
      'file:///picked.png',
    );
    expect(toast).not.toHaveBeenCalled();
  });

  it.each([
    [true, true, ['Part of this picture is cut off']],
    [false, false, ['This picture has no see-through background, so it shows as a rectangle.']],
  ])('CharacterSheet asks about a poor picture (%s, %s)', async (cutOff, seeThrough, words) => {
    const services = editorServices();
    services.characters.checkPicture = report(cutOff, seeThrough);
    await open(services);

    await tap('picture-started');

    for (const word of words) expect(screen.getByText(word)).toBeTruthy();
    expect(services.characters.setPicture).not.toHaveBeenCalled();
    await tap('keep-started');
    expect(services.characters.setPicture).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('keep-started')).toBeNull();
  });
});

describe('CharacterSheet picture that is not taken', () => {
  it('CharacterSheet keeps the old picture when another is chosen and the picker closed', async () => {
    const services = editorServices(['started']);
    services.characters.checkPicture = report(true, true);
    await open(services);
    await tap('picture-started');
    services.pickers.pickPicture = jest.fn(async () => null);

    await tap('another-started');

    expect(services.pickers.pickPicture).toHaveBeenCalledTimes(1);
    expect(services.characters.setPicture).not.toHaveBeenCalled();
    expect(screen.queryByText('Part of this picture is cut off')).toBeNull();
  });
});

describe('CharacterSheet picture that fails', () => {
  it.each([
    [new PictureRejectedError(), "That picture can't be used. Choose another."],
    [new PackFullError(), 'This pack is full. Remove a picture or sound first.'],
    [new Error('secret detail'), "That didn't save. Try again."],
  ])('CharacterSheet says why a picture was not set (%s)', async (error, words) => {
    const services = editorServices();
    services.characters.setPicture = async () => {
      throw error;
    };
    const { toast } = await open(services);

    await tap('picture-started');

    expect(toast.mock.calls).toEqual([[words]]);
  });
});

describe('CharacterSheet sounds', () => {
  it('CharacterSheet adds the chosen sound', async () => {
    const { services } = await open();

    await tap('sound-add-started');

    expect(services.characters.setSound).toHaveBeenCalledWith(
      PACK.id,
      'started',
      'file:///picked.wav',
    );
  });
});

describe('CharacterSheet sound that is refused', () => {
  it.each([
    ['too_long', 'That sound is too long. Choose one of 10 seconds or less.'],
    ['too_large', 'That file is too large. Choose one under 2 MB.'],
    ['not_audio', "That sound can't be played. Choose another."],
    ['pack_full', 'This pack is full. Remove a picture or sound first.'],
  ] as const)('CharacterSheet says that a sound is %s', async (problem, words) => {
    const services = editorServices([], ['started']);
    services.characters.setSound = async () => {
      throw new SoundRejectedError(problem);
    };
    const { toast } = await open(services);

    await tap('sound-replace-started');

    expect(toast.mock.calls).toEqual([[words]]);
    expect(screen.getByTestId('sound-play-started')).toBeTruthy();
  });

  it('CharacterSheet does nothing when the sound picker is closed', async () => {
    const services = editorServices();
    services.pickers.pickSound = async () => null;
    const { toast } = await open(services);

    await tap('sound-add-started');

    expect(services.characters.setSound).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('CharacterSheet playing', () => {
  it('CharacterSheet says that the phone is silent', async () => {
    const services = editorServices([], ['started']);
    services.characters.playSound = async () => ({ muted: true });
    const { toast } = await open(services);

    await tap('sound-play-started');

    expect(toast.mock.calls).toEqual([['Your phone is on silent.']]);
  });
});

describe('CharacterSheet sound that is stopped', () => {
  it('CharacterSheet stops the sound when it closes', async () => {
    const { services } = await open(editorServices([], ['started']));
    await tap('sound-play-started');

    await screen.unmount();

    expect(services.characters.stopSound).toHaveBeenCalled();
  });

  it('CharacterSheet stops the sound when the app goes to the background', async () => {
    const heard: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
      heard.push(listener);
      return { remove: () => undefined };
    });
    const { services } = await open(editorServices([], ['started']));

    await act(async () => heard.forEach((listener) => listener('background')));

    expect(services.characters.stopSound).toHaveBeenCalled();
    jest.restoreAllMocks();
  });

  it('CharacterSheet keeps a busy button to itself', async () => {
    const services = editorServices([], ['started']);
    services.pickers.pickSound = jest.fn(() => new Promise<string | null>(() => undefined));
    await open(services);

    await tap('sound-replace-started');
    await fireEvent.press(screen.getByTestId('sound-replace-started'));
    await wait(500);

    expect(services.pickers.pickSound).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('sound-remove-started', hidden).props.accessibilityState.busy).toBe(
      false,
    );
  });
});
