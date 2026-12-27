import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text, Vibration } from 'react-native';

import { PunButton } from '../../../src/ui/components/PunButton';
import { TaskRow } from '../../../src/ui/components/TaskRow';
import { colors } from '../../../src/ui/theme/tokens';
import { motion, resetMotion } from '../reanimatedMock';
import { followMotion, styleOf, wait } from './support';

type Mocks = typeof import('../reanimatedMock');

let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };

jest.mock('react-native-worklets', () => jest.requireActual<Mocks>('../reanimatedMock').worklets);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

let buzz: ReturnType<typeof jest.spyOn>;

beforeEach(() => {
  jest.useFakeTimers();
  resetMotion();
  followMotion();
  mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
  buzz = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.useRealTimers();
  buzz.mockRestore();
});

const nothing = () => undefined;
const title = 'Call grandma';

const textLayout = (...widths: number[]) => ({
  nativeEvent: {
    lines: widths.map((width, index) => ({ x: 2, y: index * 20, width, height: 20 })),
  },
});

describe('TaskRow', () => {
  it('TaskRow has a checkbox named by the title and a button with the second line', async () => {
    const onToggle = jest.fn<() => void>();
    const onOpen = jest.fn<() => void>();
    await render(
      <TaskRow
        title={title}
        meta={[{ text: '11:00 AM' }, { text: 'Due today', hot: true }]}
        done={false}
        onToggle={onToggle}
        onOpen={onOpen}
      />,
    );

    await fireEvent.press(screen.getByRole('checkbox', { name: title }));
    await fireEvent.press(
      screen.getByRole('button', { name: 'Call grandma, 11:00 AM, Due today' }),
    );

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(buzz).toHaveBeenCalledWith(12);
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(screen.getByText('Due today', { exact: false })).toBeTruthy();
  });

  it('TaskRow on a double tap ticks once', async () => {
    const onToggle = jest.fn<() => void>();
    await render(<TaskRow title={title} done={false} onToggle={onToggle} />);

    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(screen.getByRole('checkbox'));

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('TaskRow states and sizes', () => {
  it.each(['disabled', 'busy'] as const)('TaskRow when %s does not tick', async (state) => {
    const onToggle = jest.fn<() => void>();
    await render(<TaskRow title={title} done={false} onToggle={onToggle} {...{ [state]: true }} />);

    await fireEvent.press(screen.getByRole('checkbox'));

    expect(onToggle).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox')).toBeDisabled();
  });

  it('TaskRow lets a 200-character title wrap and the row grow', async () => {
    mockWindow = { width: 320, height: 640, scale: 2, fontScale: 2 };
    const long = 'word '.repeat(40);
    await render(<TaskRow title={long} done={false} onToggle={nothing} testID="row" />);

    expect(screen.getByText(long).props.numberOfLines).toBeUndefined();
    expect(screen.getByRole('checkbox', { name: long })).toBeTruthy();
    expect(styleOf('row').height).toBeUndefined();
  });
});

describe('TaskRow done', () => {
  it('TaskRow once ticked crosses each line of the title', async () => {
    const row = (done: boolean) => <TaskRow title={title} done={done} onToggle={nothing} />;
    await render(row(false));
    await fireEvent(screen.getByText(title), 'textLayout', textLayout(100, 60));
    expect(screen.queryByTestId('strike')).toBeNull();

    await screen.rerender(row(true));
    await wait(400);
    await screen.rerender(row(true));

    expect(screen.getByRole('checkbox')).toBeChecked();
    expect(screen.getAllByTestId('strike')).toHaveLength(2);
    expect(screen.getAllByTestId('strike')[0]).toHaveStyle({
      width: 100,
      transform: [{ scaleX: 1 }],
      transformOrigin: 'left center',
    });
    expect(screen.getByText(title)).toHaveStyle({ color: colors.muted });
  });

  it('TaskRow already done is struck before its lines are measured', async () => {
    await render(<TaskRow title={title} done onToggle={nothing} />);

    expect(screen.getByText(title)).toHaveStyle({ textDecorationLine: 'line-through' });
  });

  it('TaskRow with a right-to-left title crosses it from the right', async () => {
    const hebrew = '"להתקשר לסבתא"';
    await render(<TaskRow title={hebrew} done onToggle={nothing} />);

    await fireEvent(screen.getByText(hebrew), 'textLayout', textLayout(90));

    expect(screen.getByTestId('strike')).toHaveStyle({ transformOrigin: 'right center' });
    expect(screen.getByText(hebrew).props.style).not.toContainEqual(
      expect.objectContaining({ textAlign: 'left' }),
    );
  });
});

describe('TaskRow motion', () => {
  it('TaskRow just added slides in from the left', async () => {
    const row = () => <TaskRow title={title} done={false} onToggle={nothing} fresh testID="row" />;
    await render(row());
    expect(styleOf('row')).toMatchObject({ opacity: 0, transform: [{ translateX: -16 }] });

    await wait(350);
    await screen.rerender(row());

    expect(styleOf('row')).toMatchObject({ opacity: 1, transform: [{ translateX: 0 }] });
  });

  it('TaskRow with reduced motion is in place at once', async () => {
    motion.reduced = true;

    await render(<TaskRow title={title} done={false} onToggle={nothing} fresh testID="row" />);

    expect(styleOf('row')).toMatchObject({ opacity: 1 });
  });
});

describe('TaskRow buttons', () => {
  const rows = () => (
    <TaskRow title={title} done={false} onToggle={nothing} overCharacter>
      <PunButton pun="Called it" action="Done" title={title} onPress={nothing} />
      <Text>second</Text>
    </TaskRow>
  );
  const cellWidth = () => {
    let node = screen.getByText('second').parent;
    while (node && !node.props.style) node = node.parent;
    return JSON.stringify(node?.props.style);
  };

  it('TaskRow puts its buttons two to a line', async () => {
    await render(rows());

    expect(cellWidth()).toContain('"50%"');
    expect(cellWidth()).not.toContain('"100%"');
  });

  it.each([1, 1.4])('TaskRow 320 wide at text scale %s keeps two to a line', async (fontScale) => {
    mockWindow = { width: 320, height: 640, scale: 2, fontScale };

    await render(rows());

    expect(cellWidth()).toContain('"50%"');
    for (const words of ['Called it', 'Done']) {
      expect(screen.getByText(words).props.numberOfLines).toBeUndefined();
    }
  });

  it('TaskRow from text scale 1.5 stacks its buttons', async () => {
    mockWindow = { width: 390, height: 640, scale: 2, fontScale: 1.5 };

    await render(rows());

    expect(cellWidth()).toContain('"100%"');
  });
});

describe('TaskRow over the character', () => {
  const draw = async (fontScale: number) => {
    mockWindow = { width: 320, height: 640, scale: 2, fontScale };
    await render(<TaskRow title={title} done={false} onToggle={nothing} overCharacter />);
    const drawn = JSON.stringify(screen.toJSON());
    return { clear: drawn.includes('"20%"'), white: drawn.includes('textShadowRadius') };
  };

  it.each([1, 1.4])('TaskRow at text scale %s leaves the right fifth free', async (fontScale) => {
    expect(await draw(fontScale)).toEqual({ clear: true, white: true });
  });

  it.each([1.5, 2])('TaskRow at text scale %s gives its words the whole row', async (fontScale) => {
    expect(await draw(fontScale)).toEqual({ clear: false, white: true });
  });
});

describe('TaskRow touch area', () => {
  it('TaskRow name takes no tap outside its row, and is still 48 high', async () => {
    await render(<TaskRow title={title} done={false} onToggle={nothing} onOpen={nothing} />);

    const button = screen.getByRole('button', { name: title });
    const style = StyleSheet.flatten(button.props.style);

    expect(style).toMatchObject({ paddingVertical: 0, marginVertical: 0 });
    expect(JSON.stringify(screen.toJSON())).toContain('"minHeight":48');
  });
});
