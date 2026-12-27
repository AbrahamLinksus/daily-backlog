/** A pack with three of its pictures, as one choice. */
import { useCallback, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { PackSummary } from '../../../domain/packs';
import type { CharacterState } from '../../../domain/task';
import { characterText } from '../../../domain/text';
import { Press } from '../../components/Press';
import { colors, LARGE_TEXT, radii, type } from '../../theme/tokens';
import { PackThumb } from './PackThumb';

/** The prototype's three: the first, the fourth and the fifth state. */
const SHOWN: CharacterState[] = ['nothing_done', 'nearly_there', 'all_done'];
/** Below this width the name has no room beside the pictures. */
const NARROW = 350;

interface Props {
  pack: PackSummary;
  chosen: boolean;
  busy: boolean;
  onPress: () => Promise<void>;
}

export function PackRow({ pack, chosen, busy, onPress }: Props) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < NARROW || fontScale >= LARGE_TEXT;
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);
  return (
    <View style={styles.pack}>
      <Press
        busy={busy}
        face={[styles.face, stacked && styles.stacked, chosen && styles.chosen]}
        label={pack.name}
        onPress={onPress}
        role="radio"
        state={{ checked: chosen }}
        testID={`pack-${pack.id}`}
      >
        {chosen ? <View style={styles.wash} testID="pack-chosen" /> : null}
        <View importantForAccessibility="no-hide-descendants" style={styles.trio}>
          {SHOWN.map((state) => (
            <PackThumb key={state} packId={pack.id} state={state} onFail={fail} />
          ))}
        </View>
        <Text style={[styles.name, !stacked && styles.beside]}>{pack.name}</Text>
      </Press>
      {failed ? (
        <Text
          accessibilityLabel={`${pack.name}, ${characterText.pictureFailed}`}
          accessibilityLiveRegion="polite"
          style={styles.problem}
        >
          {characterText.pictureFailed}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pack: { gap: 4 },
  face: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 12,
    minHeight: 68,
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 14,
    borderWidth: 2,
    borderColor: colors.control,
    borderRadius: radii.button,
  },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', flexGrow: 0 },
  chosen: { borderColor: colors.accent },
  wash: { ...StyleSheet.absoluteFill, backgroundColor: colors.accent, opacity: 0.18 },
  trio: { flexDirection: 'row', gap: 2 },
  name: { ...type.body, color: colors.text },
  beside: { flex: 1 },
  problem: { ...type.small, color: colors.danger },
});
