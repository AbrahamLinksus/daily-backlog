import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Day } from '../../../src/domain/dates';
import { labelsFor, plainAction } from '../../../src/domain/labels';
import { PunButton } from '../../../src/ui/components/PunButton';
import { colors } from '../../../src/ui/theme/tokens';
import { resetMotion } from '../reanimatedMock';
import { styleOf } from './support';

type Mocks = typeof import('../reanimatedMock');

jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('../reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

beforeEach(() => resetMotion());

const title = 'Book dentist appointment';
const puns = labelsFor({
  title,
  plainLabels: false,
  labels: { done: '', snooze: '', tomorrow: '', pick: '' },
});
const day = '2026-12-25' as Day;

describe('PunButton', () => {
  it.each(['done', 'snooze', 'tomorrow', 'pick'] as const)(
    'PunButton %s shows the pun over the plain action and reads the action with the task',
    async (kind) => {
      const action = plainAction(kind, day);
      const onPress = jest.fn<() => void>();
      await render(<PunButton pun={puns[kind]} action={action} title={title} onPress={onPress} />);

      expect(screen.getByText(puns[kind])).toBeTruthy();
      expect(screen.getByText(action)).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: `${action}, ${title}` }));

      expect(onPress).toHaveBeenCalledTimes(1);
    },
  );
});

describe('PunButton looks and states', () => {
  it.each([
    ['pill', colors.accent],
    ['primary', colors.bg],
    ['ghost', colors.text],
  ] as const)('PunButton %s writes both lines in its own colour', async (look, ink) => {
    await render(
      <PunButton
        pun="Crowned it"
        action="Done"
        title={title}
        look={look}
        testID="pun"
        onPress={jest.fn<() => void>()}
      />,
    );

    for (const words of ['Crowned it', 'Done']) {
      expect(screen.getByText(words).props.style).toContainEqual({ color: ink });
      expect(screen.getByText(words).props.numberOfLines).toBeUndefined();
    }
    expect(styleOf('pun-face').height).toBeUndefined();
  });

  it('PunButton when disabled says so', async () => {
    await render(
      <PunButton
        pun="Crowned it"
        action="Done"
        title={title}
        disabled
        onPress={jest.fn<() => void>()}
      />,
    );

    expect(screen.getByRole('button')).toBeDisabled();
  });
});
