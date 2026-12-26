import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';

import { CREW_SUMMARY } from '../../../src/domain/packs';
import { NavContext, type Nav } from '../../../src/ui/nav/NavContext';
import { ToastContext } from '../../../src/ui/nav/ToastContext';
import { ContainerContext } from '../../../src/ui/services';
import { DeletePackSheet } from '../../../src/ui/sheets/DeletePackSheet';
import { SheetSaving } from '../../../src/ui/sheets/SheetContext';
import { wait } from '../components/support';
import type { FakeServices } from '../fakes/fakeServices';
import { draw } from './charactersSetup';
import { editorServices, never, PACK, tap } from './editorSetup';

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

async function ask(services: FakeServices = editorServices()) {
  services.characters.remove = jest.fn(services.characters.remove);
  const calls = await draw(<DeletePackSheet sheet={{ k: 'deletePack', id: PACK.id }} />, services);
  await wait(500);
  return { services, ...calls };
}

describe('DeletePackSheet', () => {
  it('DeletePackSheet names the pack and deletes nothing by itself', async () => {
    const { services } = await ask();

    expect(screen.getByText('Delete this pack?')).toBeTruthy();
    expect(
      screen.getByText('“Shapes” and its pictures and sounds will be removed from this phone.'),
    ).toBeTruthy();
    expect(services.characters.remove).not.toHaveBeenCalled();
  });

  it('DeletePackSheet deletes, says so and closes', async () => {
    const { services, toast, close } = await ask();

    await tap('delete-pack-confirm');

    expect(services.characters.remove).toHaveBeenCalledWith(PACK.id);
    expect(toast.mock.calls).toEqual([['Shapes deleted']]);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('DeletePackSheet closes on Cancel without deleting', async () => {
    const { services, close } = await ask();

    await tap('delete-pack-cancel');

    expect(services.characters.remove).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe('DeletePackSheet trouble', () => {
  it('DeletePackSheet stays and says so when the delete fails', async () => {
    const services = editorServices();
    services.characters.remove = async () => {
      throw new Error('secret detail');
    };
    const { toast, close } = await ask(services);

    await tap('delete-pack-confirm');

    expect(toast.mock.calls).toEqual([["That didn't save. Try again."]]);
    expect(close).not.toHaveBeenCalled();
  });

  it('DeletePackSheet lets go of a delete that does not answer', async () => {
    const services = editorServices();
    services.characters.remove = never;
    const { close } = await ask(services);

    await tap('delete-pack-confirm');
    await wait(10_000);
    await tap('delete-pack-cancel');

    expect(close).toHaveBeenCalledTimes(1);
  });

  it('DeletePackSheet ignores the second tap of the tap that opened it', async () => {
    const services = editorServices();
    services.characters.remove = jest.fn(services.characters.remove);
    await draw(<DeletePackSheet sheet={{ k: 'deletePack', id: PACK.id }} />, services);
    await wait(100);

    await tap('delete-pack-confirm');

    expect(services.characters.remove).not.toHaveBeenCalled();
  });
});

const named = (name: string) => [CREW_SUMMARY, { ...PACK, name }];
const body = (name: string) =>
  `“${name}” and its pictures and sounds will be removed from this phone.`;

describe('DeletePackSheet a pack that changes under it', () => {
  it('DeletePackSheet names the pack by a name saved after it opened', async () => {
    const { services, toast } = await ask();

    services.characters.list = async () => named('Circles');
    services.store.change([]);
    await wait(0);

    expect(screen.getByText(body('Circles'))).toBeTruthy();
    await tap('delete-pack-confirm');
    expect(toast.mock.calls).toEqual([['Circles deleted']]);
  });

  it('DeletePackSheet keeps the name once the row has gone', async () => {
    const { services } = await ask();

    services.characters.list = async () => [CREW_SUMMARY];
    services.store.change([]);
    await wait(0);

    expect(screen.getByText(body('Shapes'))).toBeTruthy();
  });

  it('DeletePackSheet closes itself for a pack that is already gone', async () => {
    const services = editorServices();
    services.characters.list = async () => [CREW_SUMMARY];

    const { close } = await ask(services);

    expect(close).toHaveBeenCalled();
    expect(screen.queryByText("The characters couldn't be loaded.")).toBeNull();
  });
});

describe('DeletePackSheet while it deletes', () => {
  it('DeletePackSheet tells the sheet host, so that back does not close it', async () => {
    const services = editorServices();
    services.characters.remove = never;
    const saving = jest.fn<(value: boolean) => void>();
    const nav = { open: jest.fn(), close: jest.fn() } as unknown as Nav;
    await render(
      <ContainerContext.Provider value={services}>
        <ToastContext.Provider value={jest.fn()}>
          <NavContext.Provider value={nav}>
            <SheetSaving.Provider value={saving}>
              <DeletePackSheet sheet={{ k: 'deletePack', id: PACK.id }} />
            </SheetSaving.Provider>
          </NavContext.Provider>
        </ToastContext.Provider>
      </ContainerContext.Provider>,
    );
    await wait(500);

    await tap('delete-pack-confirm');

    expect(saving).toHaveBeenLastCalledWith(true);
  });
});
