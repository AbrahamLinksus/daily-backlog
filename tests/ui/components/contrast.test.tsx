/** D-53 and D-54: what must stay readable, worked out from the colour tokens. */
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type TextStyle } from 'react-native';

import type { Day } from '../../../src/domain/dates';
import { Button } from '../../../src/ui/components/Button';
import { DayPicker } from '../../../src/ui/components/DayPicker';
import { PunButton } from '../../../src/ui/components/PunButton';
import { SwitchRow } from '../../../src/ui/components/SwitchRow';
import { TaskRow } from '../../../src/ui/components/TaskRow';
import { colors } from '../../../src/ui/theme/tokens';

type Mocks = typeof import('../reanimatedMock');
type Rgb = number[];
type Node = ReturnType<typeof screen.toJSON> | string;

jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('../reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

const hex = (colour: string): Rgb => [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));

function luminance(colour: Rgb): number {
  const [r = 0, g = 0, b = 0] = colour.map((part) => {
    const share = part / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(first: Rgb, second: Rgb): number {
  const [light = 0, dark = 0] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

/** The see-through middle of the card over the worst picture, pure white. */
function seeThroughOverWhite(): Rgb {
  const [r = 0, g = 0, b = 0, alpha = 0] = (colors.cardSeeThrough.match(/[\d.]+/g) ?? []).map(
    Number,
  );
  return [r, g, b].map((part) => alpha * part + (1 - alpha) * 255);
}

/** Every colour that words on the screen are drawn in, nested ones included. */
function textColours(node: Node, inherited = ''): string[] {
  if (node === null) return [];
  if (typeof node === 'string') return [inherited];
  if (Array.isArray(node)) return node.flatMap((child) => textColours(child, inherited));
  const style = StyleSheet.flatten(node.props.style as TextStyle) ?? {};
  const colour = typeof style.color === 'string' ? style.color : inherited;
  return (node.children ?? []).flatMap((child) => textColours(child as Node, colour));
}

const nothing = () => undefined;

/** The colour of every outline on the screen. */
const outlines = () =>
  Array.from(
    JSON.stringify(screen.toJSON()).matchAll(/"borderColor":"(#\w+)"/g),
    (found) => found[1],
  );
const meta = [{ text: '11:00 AM' }, { text: 'Due Sat 2 Jan' }];

const rows = {
  'a task row over the character': (
    <TaskRow title="Call" meta={meta} done={false} onToggle={nothing} overCharacter />
  ),
  'a done task row over the character': (
    <TaskRow title="Call" meta={meta} done onToggle={nothing} overCharacter />
  ),
};

describe('text over the see-through card', () => {
  it('the see-through colour is the gray of the card, so the oval is worst in its middle', () => {
    const [r, g, b] = (colors.cardSeeThrough.match(/[\d.]+/g) ?? []).map(Number);

    expect([r, g, b]).toEqual(hex(colors.card));
  });

  it.each(Object.entries(rows))('%s reads at 4.5 to 1 over pure white', async (_, row) => {
    await render(row);

    const found = textColours(screen.toJSON());

    expect(found.length).toBeGreaterThan(1);
    for (const colour of found) {
      expect(ratio(hex(colour), seeThroughOverWhite())).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('what is due soon stays orange over the character, on a solid card fill of its own', async () => {
    const soon = [{ text: 'Due today', hot: true }];
    await render(
      <TaskRow title="Call" meta={soon} done={false} onToggle={nothing} overCharacter />,
    );

    expect(screen.getByTestId('due-pill')).toHaveStyle({ backgroundColor: colors.card });
    expect(screen.getByText('Due today')).toHaveStyle({ color: colors.accent });
    expect(ratio(hex(colors.accent), hex(colors.card))).toBeGreaterThanOrEqual(4.5);
  });

  it('the line through a done title over the character is as bright as the title', async () => {
    await render(<TaskRow title="Call" done onToggle={nothing} overCharacter />);

    await fireEvent(screen.getByText('Call'), 'textLayout', {
      nativeEvent: { lines: [{ x: 0, y: 0, width: 40, height: 20 }] },
    });

    expect(screen.getByTestId('strike')).toHaveStyle({ backgroundColor: colors.text });
  });
});

describe('control outlines', () => {
  it('the control colour stands 3 to 1 against the card', () => {
    expect(ratio(hex(colors.control), hex(colors.card))).toBeGreaterThanOrEqual(3);
  });
});

describe('controls drawn in the control colour', () => {
  it('outline buttons and ghost pun buttons are drawn in it', async () => {
    await render(
      <>
        <Button label="Close" testID="close" outline onPress={nothing} />
        <PunButton pun="Gone" action="Delete" title="Call" look="ghost" onPress={nothing} />
      </>,
    );

    expect(outlines()).toEqual([colors.control, colors.control]);
  });

  it('day choices and Later are drawn in it', async () => {
    await render(
      <DayPicker
        days={[{ day: '2026-12-25' as Day, count: 0 }]}
        selected={null}
        later={false}
        onSelect={nothing}
        onLater={nothing}
      />,
    );

    expect(outlines()).toEqual([colors.control, colors.control]);
  });

  it('a switched-off switch has its track in it', async () => {
    await render(<SwitchRow title="Reminders" on={false} onChange={nothing} />);

    const tracks = JSON.stringify(screen.toJSON());

    expect(tracks).toContain(`"backgroundColor":"${colors.control}"`);
  });
});
