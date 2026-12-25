import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { useEffect } from 'react';

import { saveFailedText } from '../../../src/domain/text';
import { useAction } from '../../../src/ui/hooks/useAction';
import { ToastContext } from '../../../src/ui/nav/ToastContext';

async function action() {
  const show = jest.fn<(message: string) => void>();
  let run: ReturnType<typeof useAction> | undefined;
  function Probe() {
    const held = useAction();
    useEffect(() => {
      run = held;
    });
    return null;
  }
  await render(
    <ToastContext.Provider value={show}>
      <Probe />
    </ToastContext.Provider>,
  );
  if (!run) throw new Error('no action');
  return { run, show };
}

describe('useAction', () => {
  it('useAction shows the message of what was saved', async () => {
    const { run, show } = await action();

    expect(await run(async () => ({ message: 'Saved' }))).toBe(true);
    expect(show).toHaveBeenCalledWith('Saved');
  });

  it('useAction answers false when the store was busy', async () => {
    const { run } = await action();

    expect(await run(async () => ({ message: saveFailedText }))).toBe(false);
  });

  it('useAction turns a rejection into the message, without the error', async () => {
    const { run, show } = await action();

    const saved = await run(async () => {
      throw new Error('secret detail');
    });

    expect([saved, show.mock.calls]).toEqual([false, [[saveFailedText]]]);
  });

  it('useAction shows nothing for a call without a message', async () => {
    const { run, show } = await action();

    expect(await run(async () => undefined)).toBe(true);
    expect(show).not.toHaveBeenCalled();
  });
});
