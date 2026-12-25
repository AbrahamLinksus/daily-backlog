/** Steps that the shell's tests share. Each file does its own `jest.mock`. */
import { act, fireEvent, screen } from '@testing-library/react-native';

import type { Sheet } from '../../../src/ui/nav/navReducer';
import { wait } from '../components/support';
import { shell } from './standIns';

export const hidden = { includeHiddenElements: true };
export const heading = (name: string) => screen.queryByRole('header', { name });
export const sheetsOpen = () => screen.queryAllByTestId('sheet-card', hidden).length;
export const toasts = () => screen.queryAllByTestId('toast', hidden);
export const modal = () => screen.root?.queryAll((node) => Boolean(node.props.onRequestClose))[0];

/** Presses the last such control, which is the one on top, and waits out the double-tap time. */
export async function press(testID: string) {
  await fireEvent.press(screen.getAllByTestId(testID).at(-1) as never);
  await wait(500);
}

export const openSheet = (sheet: Sheet) => act(async () => shell.nav?.open(sheet));
export const say = (message: string) => act(async () => shell.say?.(message));
