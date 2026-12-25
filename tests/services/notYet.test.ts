/** The switch that holds back what a later milestone brings. It goes with the switch. */
import { expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

it('manifest before M5 has the widget turned off, so Android does not offer it', () => {
  const manifest = readFileSync(
    join(__dirname, '../../modules/backlog-native/android/src/main/AndroidManifest.xml'),
    'utf8',
  );
  const provider = /<receiver[^>]*BacklogWidgetProvider"[^>]*>/.exec(manifest)?.[0];

  expect(provider).toContain('android:enabled="false"');
});
