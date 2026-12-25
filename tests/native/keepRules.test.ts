/** R8 renames classes in the release build; some of their names are read at run time. */
import { expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8');

/** expo-modules-core makes an exception's code from its class name (`CodedException.inferCode`). */
it('the release build keeps the name of the closed-picker exception', () => {
  const rules = read('modules/backlog-native/android/consumer-rules.pro').split(/\r?\n/);
  const library = read(
    'node_modules/expo-file-system/android/src/main/java/expo/modules/filesystem/FileSystemExceptions.kt',
  );

  expect(rules).toContain('-keepnames class expo.modules.filesystem.PickerCancelledException');
  expect(library).toContain('package expo.modules.filesystem\n');
  expect(library).toMatch(
    /class PickerCancelledException :\s+CodedException\("The file picker was cancelled by the user"\)/,
  );
});
