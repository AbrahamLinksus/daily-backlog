/** Only rows that work: reminders, Notion, backup and the widget add theirs with their tasks. */
import { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { characterText, commonText, spokenAction } from '../../domain/text';
import { Press } from '../components/Press';
import { useNav } from '../nav/NavContext';
import { colors, LARGE_TEXT, radii, type } from '../theme/tokens';
import { usePacks } from './characters/usePacks';
import { ANSWER_LIMIT_MS, startLimit } from './characters/withLimit';
import { SheetFrame } from './SheetFrame';

/** The chosen pack's name, or how far reading it has got. */
function useCharacterNote(): string {
  const { status, packs, chosen } = usePacks();
  const [late, setLate] = useState(false);
  const unread = chosen === undefined;
  // The list has its own limit; this one is for the choice, which may never be read.
  useEffect(
    () => (unread ? startLimit(ANSWER_LIMIT_MS, () => setLate(true)) : undefined),
    [unread],
  );
  const name = packs?.find((pack) => pack.id === chosen)?.name;
  if (name !== undefined) return name;
  const failed = status === 'error' || (unread && late);
  return failed ? characterText.listFailed : characterText.loading;
}

export function SettingsSheet() {
  const nav = useNav();
  const note = useCharacterNote();
  // With large text Change goes below the words, which would else break inside a word.
  const large = useWindowDimensions().fontScale >= LARGE_TEXT;
  return (
    <SheetFrame title={commonText.settings}>
      <View style={[styles.row, large && styles.stacked]} testID="settings-row">
        <View style={!large && styles.words}>
          <Text style={styles.title}>{characterText.heading}</Text>
          <Text accessibilityLiveRegion="polite" style={styles.note}>
            {note}
          </Text>
        </View>
        <Press
          face={[styles.pill, large && styles.snug]}
          label={spokenAction(characterText.change, characterText.heading)}
          // In place of Settings, as in the prototype: Close then shows Today.
          onPress={() => nav.replace({ k: 'characters' })}
          testID="settings-character"
        >
          <Text style={styles.pillText}>{characterText.change}</Text>
        </Press>
      </View>
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  /** In the column the face would else take the spare height and hide its word. */
  snug: { flexGrow: 0 },
  words: { flex: 1 },
  title: { ...type.body, color: colors.text },
  note: { ...type.small, color: colors.muted },
  pill: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: radii.pill,
  },
  pillText: { ...type.pun, color: colors.accent },
});
