import { expect, it } from '@jest/globals';

import type { NativeModuleApi } from '../../../src/adapters/native/nativeModule';
import { NativeDataError } from '../../../src/adapters/native/parse';
import { ExpoPictureTools } from '../../../src/adapters/native/pictureTools';
import { NotAPackError, PictureRejectedError } from '../../../src/domain/errors';
import type { PackManifest } from '../../../src/ports/native';
import fixture from '../../fixtures/shared/pack-manifest.json';

const json = (value: object) => async () => JSON.stringify({ version: 1, ...value });
const refuse = (code: string) => async () => {
  throw Object.assign(new Error('made up'), { code });
};
const tools = (functions: Partial<NativeModuleApi>) =>
  new ExpoPictureTools(functions as NativeModuleApi);

const picture = { file: 'f', stillFile: 'f', width: 3, height: 4, animated: false };
const sound = { file: 's', hash: 'h', type: 'wav', bytes: 1, durationMs: 2 };

it('inspect and save read the answers', async () => {
  const report = { cutOff: true, seeThrough: false, animated: false };
  const native = tools({ inspectPicture: json(report), savePicture: json(picture) });

  expect(await native.inspect('u')).toEqual(report);
  expect(await native.save('u', 'packs/x', 'started')).toEqual(picture);
});

it('importPack reads the states that are there', async () => {
  const pack = {
    name: 'Shapes',
    pictures: { started: { ...picture, mirror: true } },
    sounds: { all_done: sound },
    soundsDropped: 1,
  };

  expect(await tools({ importPack: json(pack) }).importPack('u', 'packs/x')).toEqual(pack);
});

it('includedPacks gives the names, and a wrong shape throws', async () => {
  expect(await tools({ includedPacks: json({ names: ['a'] }) }).includedPacks()).toEqual(['a']);
  await expect(tools({ includedPacks: json({ names: [1] }) }).includedPacks()).rejects.toThrow(
    NativeDataError,
  );
});

it('a refusal of the module becomes its domain error', async () => {
  const native = tools({
    importPack: refuse('ERR_NOT_A_PACK'),
    savePicture: refuse('ERR_BAD_PICTURE'),
    inspectPicture: refuse('ERR_PICTURE'),
  });

  await expect(native.importPack('u', 'f')).rejects.toThrow(NotAPackError);
  await expect(native.save('u', 'f', 'n')).rejects.toThrow(PictureRejectedError);
  await expect(native.inspect('u')).rejects.toThrow('made up');
});

it('exportPack sends the manifest as versioned JSON, with the folder and the name', async () => {
  const sent: string[][] = [];
  const native = tools({ exportPack: async (...args) => void sent.push(args) });
  const { version: _, ...manifest } = fixture;

  await native.exportPack(manifest as PackManifest, 'content://made.up/tree/a', 'Shapes.pack.json');

  const [[json = '', ...rest] = []] = sent;
  expect(JSON.parse(json)).toEqual(fixture);
  expect(rest).toEqual(['content://made.up/tree/a', 'Shapes.pack.json']);
});

it('a save the module could not finish rejects', async () => {
  const native = tools({ exportPack: refuse('ERR_PICTURE') });
  const manifest = { name: 'a', pictures: {}, sounds: {} };

  await expect(native.exportPack(manifest, 'f', 'n')).rejects.toThrow('made up');
});
