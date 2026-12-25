import { expect, it } from '@jest/globals';

import type { NativeModuleApi } from '../../../src/adapters/native/nativeModule';
import { NativeDataError } from '../../../src/adapters/native/parse';
import { ExpoSystemDialogs } from '../../../src/adapters/native/systemDialogs';
import { clockOf, dayOf } from '../../../src/domain/dates';

const sent: string[] = [];
const answers = (value: unknown) => async (json: string) => {
  sent.push(json);
  return JSON.stringify({ version: 1, value });
};
const dialogs = (value: unknown) =>
  new ExpoSystemDialogs({
    pickDate: answers(value),
    pickTime: answers(value),
  } as unknown as NativeModuleApi);

it('pickDate sends the start and minimum and gives the chosen day', async () => {
  sent.length = 0;

  const day = await dialogs('2027-03-28').pickDate(null, dayOf(2027, 3, 1));

  expect(day).toBe('2027-03-28');
  expect(JSON.parse(sent[0] ?? '')).toEqual({ version: 1, start: null, min: '2027-03-01' });
});

it('pickTime sends the start and gives the chosen time', async () => {
  sent.length = 0;

  const time = await dialogs('00:05').pickTime(clockOf(17, 30));

  expect(time).toBe('00:05');
  expect(JSON.parse(sent[0] ?? '')).toEqual({ version: 1, start: '17:30' });
});

it('a cancelled dialog gives null', async () => {
  expect(await dialogs(null).pickDate(null, null)).toBeNull();
  expect(await dialogs(null).pickTime(null)).toBeNull();
});

it('an answer that is not a day or a time throws', async () => {
  await expect(dialogs('2027-02-30').pickDate(null, null)).rejects.toThrow(NativeDataError);
  await expect(dialogs('24:00').pickTime(null)).rejects.toThrow(NativeDataError);
  await expect(dialogs(undefined).pickTime(null)).rejects.toThrow(NativeDataError);
});
