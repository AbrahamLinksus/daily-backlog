import { expect, it } from '@jest/globals';

import { ExpoNativeBridge } from '../../../src/adapters/native/nativeBridge';
import type { NativeModuleApi } from '../../../src/adapters/native/nativeModule';
import { NativeDataError, parseStatus } from '../../../src/adapters/native/parse';
import { ExpoReminderSystem } from '../../../src/adapters/native/reminderSystem';
import { ExpoSoundTools } from '../../../src/adapters/native/soundTools';
import { action } from '../../fakes/fakeNative';

const sent: string[] = [];
const answers: Record<string, object> = {};
const reply = (name: string) => async (arg?: string) => {
  if (arg !== undefined) sent.push(arg);
  return JSON.stringify({ version: 1, ...answers[name] });
};
const native: NativeModuleApi = {
  checkFolder: async () => '',
  listFolder: async () => '',
  createFile: async () => '',
  readFile: async () => '',
  writeFile: async () => undefined,
  deleteFile: async () => undefined,
  readActions: reply('read'),
  publish: reply('publish'),
  scheduleTest: async (json) => void sent.push(json),
  status: reply('status'),
  openSettings: async (page) => void sent.push(page),
  saveSound: (_uri, folder) => reply('save')(folder),
  playSound: reply('play'),
  stopSound: reply('stop'),
  inspectPicture: reply('inspect'),
  savePicture: (_uri, _folder, name) => reply('picture')(name),
  importPack: (_uri, folder) => reply('pack')(folder),
  exportPack: async (manifest) => void sent.push(manifest),
  includedPacks: reply('included'),
  pickDate: reply('day'),
  pickTime: reply('time'),
  canPinWidget: reply('canPin'),
  requestPinWidget: reply('pin'),
  addListener: () => ({ remove: () => void sent.push('removed') }),
};

it('readActions gives the recorded actions', async () => {
  answers.read = { seq: 1, actions: [action()] };

  expect(await new ExpoNativeBridge(native).readActions()).toEqual({
    seq: 1,
    actions: [action()],
  });
});

it('readActions with a wrong shape or version throws', async () => {
  answers.read = { seq: 1, actions: [{ ...action(), kind: 'other' }] };
  const bridge = new ExpoNativeBridge(native);

  await expect(bridge.readActions()).rejects.toThrow(NativeDataError);
  expect(() => parseStatus('{"version":2}')).toThrow(NativeDataError);
});

it('publish sends versioned JSON and reads the result', async () => {
  answers.publish = { result: 'older_store' };
  const bridge = new ExpoNativeBridge(native);
  sent.length = 0;

  const result = await bridge.publish({ storeSeq: 3 } as never);
  bridge.onActionsRecorded(() => undefined)();

  expect(result).toEqual({ result: 'older_store' });
  expect(sent).toEqual(['{"version":1,"storeSeq":3}', 'removed']);
});

it('reminder and sound calls pass through', async () => {
  const flags = {
    notifications: true,
    channelOn: false,
    exactAlarms: true,
    batteryUnrestricted: false,
  };
  const saved = { file: 'f', hash: 'h', type: 'wav', bytes: 1, durationMs: 2 };
  Object.assign(answers, {
    status: flags,
    save: saved,
    play: { muted: true },
    stop: { playing: true },
  });
  const system = new ExpoReminderSystem(native);
  const tools = new ExpoSoundTools(native);

  await system.openSettings('battery');
  await system.scheduleTest({ id: 'test' } as never);

  expect(await system.status()).toEqual(flags);
  expect(await tools.save('u', 'packs/x/sounds')).toEqual(saved);
  expect(await tools.play({ kind: 'crew', name: 'started' })).toEqual({ muted: true });
  expect(await tools.stop()).toBe(true);
  answers.stop = { playing: false };
  expect(await tools.stop()).toBe(false);
  answers.save = { problem: 'too_large' };
  expect(await tools.save('u', 'f')).toEqual({ problem: 'too_large' });
});
