import { StyleSheet, Text, useWindowDimensions } from 'react-native';

import { commonText } from '../../../domain/text';
import { colors, type } from '../../theme/tokens';

/** DESIGN.md: a screen title is 34 to 42, a tenth of the window's width. */
const titleSize = (width: number) => Math.min(Math.max(width * 0.1, 34), 42);

export function WeekTitle({ gutter }: { gutter: number }) {
  const size = titleSize(useWindowDimensions().width);
  return (
    <Text
      accessibilityRole="header"
      style={[styles.title, { marginHorizontal: gutter, fontSize: size, lineHeight: size * 1.15 }]}
    >
      {commonText.week}
    </Text>
  );
}

const styles = StyleSheet.create({
  title: {
    ...type.title,
    color: colors.text,
    paddingTop: 24,
    paddingHorizontal: 4,
    paddingBottom: 16,
  },
});
