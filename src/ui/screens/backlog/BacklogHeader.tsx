import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { backlogText, commonText } from '../../../domain/text';
import { colors, type } from '../../theme/tokens';

/** DESIGN.md: a screen title is 34 to 42, a tenth of the window's width. */
const titleSize = (width: number) => Math.min(Math.max(width * 0.1, 34), 42);

export function BacklogHeader({ count, gutter }: { count: number; gutter: number }) {
  const size = titleSize(useWindowDimensions().width);
  return (
    <View style={[styles.top, { marginHorizontal: gutter }]}>
      {/* One word: with large text in a narrow column it gets smaller and is not broken. */}
      <Text
        accessibilityRole="header"
        adjustsFontSizeToFit
        numberOfLines={1}
        style={[styles.title, { fontSize: size, lineHeight: size * 1.15 }]}
      >
        {commonText.backlog}
      </Text>
      <Text style={styles.summary}>{backlogText.summary(count)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingTop: 24, paddingHorizontal: 4, paddingBottom: 16 },
  title: { ...type.title, color: colors.text },
  summary: { ...type.body, color: colors.muted },
});
