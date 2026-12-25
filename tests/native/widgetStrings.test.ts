/**
 * @jest-environment node
 */
// T-03 criterion 1: the fixed Kotlin texts (CONVENTIONS section 1) and channel names (LLD 13.6).
import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { captures, strings } from './resourceFiles';

const SNAPSHOT_KT = join(
  __dirname,
  '../../modules/backlog-native/android/src/main/java/app/dailybacklog/nativekit/logic/WidgetSnapshot.kt',
);
const states = () => captures(readFileSync(SNAPSHOT_KT, 'utf8'), /[A-Z_]+\(\s*"([a-z_]+)"\s*\)/g);

describe('strings.xml', () => {
  it.each([
    ['widget_setup', 'Open the app to finish setup'],
    ['widget_nothing_planned', 'Nothing planned today'],
    ['widget_more', '%1$d more'],
    ['widget_count', '%1$d of %2$d'],
    ['widget_tick_done', 'Done: %1$s'],
    ['widget_tick_open', 'Not done: %1$s'],
    ['reminder_snoozed', "I'll remind you in an hour"],
    ['reminder_already_done', 'Already done'],
    ['channel_reminders', 'Reminders'],
    ['channel_confirmations', 'Confirmations'],
    ['channel_group_sounds', 'Character sounds'],
    ['channel_sound_nearly_there', 'Reminders: nearly there'],
  ])('strings.xml %s reads "%s"', (name, text) => {
    expect(strings()[name]).toBe(text);
  });
});

describe('strings.xml as a whole', () => {
  it('strings.xml has one sound channel name for each character state', () => {
    const expected = states().map((state) => [
      `channel_sound_${state}`,
      `Reminders: ${state.replaceAll('_', ' ')}`,
    ]);
    const actual = Object.entries(strings()).filter(([name]) => name.startsWith('channel_sound_'));

    expect(expected).toHaveLength(6);
    expect(actual).toEqual(expected);
  });

  it('strings.xml holds no words beyond the fixed texts, the count and channel names', () => {
    expect(Object.keys(strings())).toHaveLength(8 + 3 + 6);
  });

  it('strings.xml texts have no exclamation marks or emoji', () => {
    const offending = Object.values(strings()).filter((text) =>
      /!|\p{Extended_Pictographic}/u.test(text),
    );

    expect(offending).toEqual([]);
  });
});
