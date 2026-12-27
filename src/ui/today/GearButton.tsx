/** The settings button: the prototype's two sliders, drawn with plain views. */
import { StyleSheet, View } from 'react-native';

import { commonText } from '../../domain/text';
import { Press } from '../components/Press';
import { colors, radii, TOUCH_SLACK, TOUCH_TARGET } from '../theme/tokens';

export function GearButton({ onPress }: { onPress: () => void }) {
  return (
    <Press
      face={styles.face}
      label={commonText.settings}
      onPress={onPress}
      style={styles.area}
      testID="today-settings"
    >
      <View style={styles.icon}>
        <View style={[styles.bar, styles.topLeft]} />
        <View style={[styles.bar, styles.topRight]} />
        <View style={[styles.knob, styles.topKnob]} />
        <View style={[styles.bar, styles.bottomLeft]} />
        <View style={[styles.bar, styles.bottomRight]} />
        <View style={[styles.knob, styles.bottomKnob]} />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  area: { width: TOUCH_TARGET, height: TOUCH_TARGET + 2 * TOUCH_SLACK },
  face: { borderRadius: radii.button },
  icon: { width: 26, height: 26 },
  bar: { position: 'absolute', height: 2, borderRadius: 1, backgroundColor: colors.muted },
  topLeft: { left: 4, top: 7, width: 11 },
  topRight: { left: 20, top: 7, width: 2 },
  bottomLeft: { left: 4, top: 17, width: 2 },
  bottomRight: { left: 11, top: 17, width: 11 },
  knob: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: colors.muted,
  },
  topKnob: { left: 14, top: 4.5 },
  bottomKnob: { left: 5, top: 14.5 },
});
