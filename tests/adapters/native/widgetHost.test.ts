import { expect, it } from '@jest/globals';

import type { NativeModuleApi } from '../../../src/adapters/native/nativeModule';
import { NativeDataError } from '../../../src/adapters/native/parse';
import { ExpoWidgetHost } from '../../../src/adapters/native/widgetHost';

const host = (answer: unknown) =>
  new ExpoWidgetHost({
    requestPinWidget: async () => JSON.stringify(answer),
  } as unknown as NativeModuleApi);

it('requestPin gives what the launcher answered', async () => {
  expect(await host({ version: 1, value: true }).requestPin()).toBe(true);
  expect(await host({ version: 1, value: false }).requestPin()).toBe(false);
});

it('requestPin with an answer that is not yes or no throws', async () => {
  await expect(host({ version: 1, value: 'yes' }).requestPin()).rejects.toThrow(NativeDataError);
  await expect(host({ version: 2, value: true }).requestPin()).rejects.toThrow(NativeDataError);
});

const asking = (canPinWidget: () => Promise<string>) =>
  new ExpoWidgetHost({ canPinWidget } as unknown as NativeModuleApi);

it('canPin gives what the phone answered', async () => {
  expect(await asking(async () => '{"version":1,"value":true}').canPin()).toBe(true);
  expect(await asking(async () => '{"version":1,"value":false}').canPin()).toBe(false);
});

it('canPin says no when the call or its answer fails', async () => {
  expect(await asking(async () => Promise.reject(new Error('lost'))).canPin()).toBe(false);
  expect(await asking(async () => 'not json').canPin()).toBe(false);
  expect(await asking(async () => '{"version":2,"value":true}').canPin()).toBe(false);
});
