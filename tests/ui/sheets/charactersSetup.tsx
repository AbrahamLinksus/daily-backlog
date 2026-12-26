/** What both sheets' tests share. Each file does its own `jest.mock`. */
import { jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { CREW_SUMMARY, type Art, type PackSummary } from '../../../src/domain/packs';
import { NavContext, type Nav } from '../../../src/ui/nav/NavContext';
import { ToastContext } from '../../../src/ui/nav/ToastContext';
import { ContainerContext } from '../../../src/ui/services';
import { FakeServices } from '../fakes/fakeServices';

export const PACK: PackSummary = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Shapes',
  origin: 'imported',
};

export const fileArt: Art = {
  kind: 'file',
  uri: 'file:///shape.webp',
  stillUri: 'file:///shape-still.webp',
  mirror: false,
  width: 10,
  height: 10,
  animated: true,
};

export function packServices(): FakeServices {
  const services = new FakeServices();
  services.characters.list = async () => [CREW_SUMMARY, PACK];
  services.characters.artFor = (packId, state) =>
    packId === PACK.id ? fileArt : { kind: 'crew', name: state };
  services.characters.select = jest.fn(async (packId: string) => {
    services.store.settings.selectedPackId = packId;
    services.store.change([]);
  });
  return services;
}

export async function draw(sheet: ReactElement, services: FakeServices) {
  const go = jest.fn<Nav['replace']>();
  const toast = jest.fn<(message: string) => void>();
  const close = jest.fn<Nav['close']>();
  const nav: Nav = {
    tab: 'today',
    sheets: [],
    go: jest.fn(),
    open: go,
    replace: go,
    close,
  };
  await render(
    <ContainerContext.Provider value={services}>
      <ToastContext.Provider value={toast}>
        <NavContext.Provider value={nav}>{sheet}</NavContext.Provider>
      </ToastContext.Provider>
    </ContainerContext.Provider>,
  );
  return { replace: go, toast, close };
}
