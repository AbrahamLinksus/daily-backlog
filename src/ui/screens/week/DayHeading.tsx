/** A day's name, and at the other side its date: one heading for a screen reader. */
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, type } from '../../theme/tokens';
import { WeekSlice } from './WeekSlice';

interface Props {
  title: string;
  /** None on "Later". */
  note: string | null;
  today: boolean;
  first: boolean;
  gutter: number;
}

function Heading({ title, note, today, first, gutter }: Props) {
  return (
    <WeekSlice divided={!first} first={first} gutter={gutter}>
      <View
        accessible
        accessibilityLabel={note === null ? title : `${title}, ${note}`}
        accessibilityRole="header"
        style={styles.heading}
      >
        <Text style={[styles.title, today && styles.today]}>{title}</Text>
        {note === null ? null : <Text style={styles.note}>{note}</Text>}
      </View>
    </WeekSlice>
  );
}

export const DayHeading = memo(Heading);

const styles = StyleSheet.create({
  // With large text the date goes under the name.
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    columnGap: 12,
  },
  title: { ...type.miniTitle, color: colors.text, flexShrink: 1 },
  today: { color: colors.accent },
  note: { ...type.small, color: colors.muted },
});
