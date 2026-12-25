import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { dayOf } from '../../../src/domain/dates';
import { useDialogs } from '../../../src/ui/hooks/useDialogs';
import { ContainerContext, type Services } from '../../../src/ui/services';
import { FakeServices } from '../fakes/fakeServices';

const failing = (code: string) => async (): Promise<never> => {
  throw Object.assign(new Error('secret detail'), { code });
};

async function dialogsOver(dialogs: Services['dialogs']) {
  const services = new FakeServices();
  services.dialogs = dialogs;
  let held: Services['dialogs'] | undefined;
  function Probe() {
    held = useDialogs();
    return null;
  }
  await render(
    <ContainerContext.Provider value={services}>
      <Probe />
    </ContainerContext.Provider>,
  );
  if (!held) throw new Error('no dialogs');
  return held;
}

describe('useDialogs', () => {
  it('useDialogs passes the choice on', async () => {
    const day = dayOf(2026, 12, 31);
    const dialogs = await dialogsOver({ pickDate: async () => day, pickTime: async () => null });

    expect(await dialogs.pickDate(null, null)).toBe(day);
    expect(await dialogs.pickTime(null)).toBeNull();
  });

  it('useDialogs answers nothing when a dialog cannot be shown', async () => {
    const dialogs = await dialogsOver({
      pickDate: failing('ERR_DIALOG'),
      pickTime: failing('ERR_DIALOG'),
    });

    expect(await dialogs.pickDate(null, null)).toBeNull();
    expect(await dialogs.pickTime(null)).toBeNull();
  });

  it('useDialogs passes other failures on', async () => {
    const dialogs = await dialogsOver({
      pickDate: failing('ERR_BAD_PAYLOAD'),
      pickTime: async () => null,
    });

    await expect(dialogs.pickDate(null, null)).rejects.toThrow('secret detail');
  });
});
