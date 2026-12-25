/** Each kind of sheet is drawn by its own file, whatever that file holds (LLD §9.2). */
import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { createElement } from 'react';
import { Text } from 'react-native';

import type { Sheet } from '../../../src/ui/nav/navReducer';

const FILES: Record<Sheet['k'], string> = {
  add: 'AddSheet',
  pick: 'PickSheet',
  task: 'TaskSheet',
  delete: 'DeleteSheet',
  review: 'ReviewSheet',
  plan: 'PlanSheet',
  settings: 'SettingsSheet',
  characters: 'CharacterSheet',
  deletePack: 'DeletePackSheet',
  connect: 'ConnectSheet',
  reminderSetup: 'ReminderSetupSheet',
  restore: 'RestoreSheet',
};

for (const name of Object.values(FILES)) {
  jest.doMock(`../../../src/ui/sheets/${name}`, () => ({
    [name]: () => createElement(Text, null, `file ${name}`),
  }));
}

const { SheetContent } = jest.requireActual<typeof import('../../../src/ui/sheets/SheetContent')>(
  '../../../src/ui/sheets/SheetContent',
);

describe('SheetContent', () => {
  it.each(Object.entries(FILES))('SheetContent draws %s with %s', async (k, name) => {
    await render(<SheetContent sheet={{ k, id: 'x' } as Sheet} />);

    expect(screen.getByText(`file ${name}`)).toBeTruthy();
  });
});
