import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef, type ComponentRef } from 'react';
import type { TextInput } from 'react-native';

import { dayOf, type Day } from '../../../src/domain/dates';
import { DeadlineField } from '../../../src/ui/components/DeadlineField';
import { TextField } from '../../../src/ui/components/TextField';
import { colors } from '../../../src/ui/theme/tokens';
import { ContainerContext } from '../../../src/ui/services';
import { FakeServices } from '../fakes/fakeServices';
import { styleOf } from './support';

type Mocks = typeof import('../reanimatedMock');

jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../reanimatedMock').reanimated,
);

const DUE = dayOf(2026, 12, 31);

async function deadline(value: Day | null, picked: Day | null) {
  const services = new FakeServices();
  services.dialogs = { pickDate: async () => picked, pickTime: async () => null };
  const changed = jest.fn<(day: Day | null) => void>();
  await render(
    <ContainerContext.Provider value={services}>
      <DeadlineField onChange={changed} value={value} />
    </ContainerContext.Provider>,
  );
  return changed;
}

describe('TextField', () => {
  it('TextField is named by its label, takes text and shows its note', async () => {
    const changed = jest.fn<(text: string) => void>();
    await render(
      <TextField label="Title" note="181 of 200" onChangeText={changed} testID="box" value="" />,
    );

    await fireEvent.changeText(screen.getByLabelText('Title'), 'Milk');

    expect(changed).toHaveBeenCalledWith('Milk');
    expect(screen.getByText('181 of 200')).toBeTruthy();
  });

  it('TextField marks the box it is in', async () => {
    await render(
      <TextField label="Notes" multiline onChangeText={jest.fn()} testID="box" value="" />,
    );
    expect(styleOf('box').borderColor).toBe(colors.control);

    await fireEvent(screen.getByTestId('box'), 'focus');
    expect(styleOf('box').borderColor).toBe(colors.accent);
    await fireEvent(screen.getByTestId('box'), 'blur');

    expect(styleOf('box').borderColor).toBe(colors.control);
  });
});

describe('TextField for a list of entries', () => {
  it('TextField passes on its limit, its enter key behavior and its ref', async () => {
    const ref = createRef<ComponentRef<typeof TextInput>>();
    await render(
      <TextField
        label="Title"
        maxLength={200}
        onChangeText={jest.fn()}
        ref={ref}
        submitBehavior="submit"
        testID="box"
        value=""
      />,
    );

    expect(screen.getByTestId('box').props).toMatchObject({
      maxLength: 200,
      submitBehavior: 'submit',
    });
    expect(ref.current).not.toBeNull();
  });
});

describe('DeadlineField', () => {
  it('DeadlineField outlines its date box in the control colour', async () => {
    await deadline(null, null);

    const drawn = JSON.stringify(screen.toJSON()).match(/"borderColor":"#\w+"/g);

    expect(drawn).toEqual([`"borderColor":"${colors.control}"`]);
  });

  it('DeadlineField without a day offers the dialog and no Clear', async () => {
    const changed = await deadline(null, DUE);

    await fireEvent.press(screen.getByTestId('deadline-pick'));

    expect(changed).toHaveBeenCalledWith(DUE);
    expect(screen.queryByTestId('deadline-clear')).toBeNull();
  });

  it('DeadlineField keeps the day when the dialog is closed, and clears it on Clear', async () => {
    const changed = await deadline(DUE, null);
    expect(screen.getByText('Thursday 31 Dec')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('deadline-pick'));
    expect(changed).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('deadline-clear'));

    expect(changed).toHaveBeenCalledWith(null);
  });
});
