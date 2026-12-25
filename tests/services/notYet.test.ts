/** The two switches that hold back what later milestones bring. Each goes with its switch. */
import { expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Publisher } from '../../src/services/publisher';
import { servicesFixture } from './setup';

const services = servicesFixture();

it('publish before M4 hands Kotlin no alarms', async () => {
  const s = await services();
  await s.seed();
  await s.store.mutate((tx) => tx.setSetting('gaveUpOn', null));
  const { store, drain, native, clock, logger, shelf } = s;
  const asShipped = new Publisher({
    ...{ store, drain, clock, logger, packs: shelf.reader, bridge: native },
    connected: () => true,
  });

  expect(await asShipped.publishChecked()).toBe(true);

  expect(native.published[0]?.alarms).toEqual([]);
});

it('manifest before M5 has the widget turned off, so Android does not offer it', () => {
  const manifest = readFileSync(
    join(__dirname, '../../modules/backlog-native/android/src/main/AndroidManifest.xml'),
    'utf8',
  );
  const provider = /<receiver[^>]*BacklogWidgetProvider"[^>]*>/.exec(manifest)?.[0];

  expect(provider).toContain('android:enabled="false"');
});
