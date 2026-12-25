import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { SheetUnsaved } from '../../../src/ui/sheets/SheetContext';
import { useUnsaved } from '../../../src/ui/sheets/useUnsaved';

function Fields({ unsaved }: { unsaved: boolean }) {
  useUnsaved(unsaved);
  return null;
}

async function fields(unsaved: boolean) {
  const tell = jest.fn<(value: boolean) => void>();
  const at = (value: boolean) => (
    <SheetUnsaved.Provider value={tell}>
      <Fields unsaved={value} />
    </SheetUnsaved.Provider>
  );
  const view = await render(at(unsaved));
  return { tell, view, set: (value: boolean) => view.rerender(at(value)) };
}

describe('useUnsaved', () => {
  it('useUnsaved clears the flag when its fields go away', async () => {
    const { tell, view } = await fields(true);

    await view.unmount();

    expect(tell.mock.calls).toEqual([[true], [false]]);
  });

  it('useUnsaved clears the flag once the text is saved', async () => {
    const { tell, set } = await fields(true);

    await set(false);

    expect(tell.mock.calls).toEqual([[true], [false]]);
  });

  it('useUnsaved says nothing while there is nothing unsaved', async () => {
    const { tell, view } = await fields(false);

    await view.unmount();

    expect(tell).not.toHaveBeenCalled();
  });
});
