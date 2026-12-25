/** The list is virtualised, so each item draws its own slice of the raised card. */
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, radii, shadows } from '../../theme/tokens';

/**
 * Slices that only touch can leave a hairline of page between them, where a height ends on part of a
 * pixel. So each but the first lies over the one above by this much, and each but the last has as
 * much spare room at its foot, so that nothing is covered and nothing moves.
 */
const SEAM = 1;

export interface SliceProps {
  gutter: number;
  /** The card's first and last slice. */
  first?: boolean;
  last?: boolean;
  /** A line above: a new day starts here. */
  divided?: boolean;
  /** The day ends here. */
  endsDay?: boolean;
  children: ReactNode;
}

export function WeekSlice({ gutter, first, last, divided, endsDay, children }: SliceProps) {
  return (
    <View
      testID="week-slice"
      style={[
        styles.slice,
        { marginHorizontal: gutter },
        divided && styles.divided,
        endsDay && styles.endsDay,
        first && styles.first,
        last && styles.last,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  slice: {
    paddingHorizontal: 20,
    backgroundColor: colors.card,
    borderColor: colors.edge,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    marginTop: -SEAM,
    paddingBottom: SEAM,
  },
  divided: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
  endsDay: { paddingBottom: 10 + SEAM },
  first: {
    marginTop: 0,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopLeftRadius: radii.card,
    borderTopRightRadius: radii.card,
  },
  last: {
    paddingBottom: 30,
    borderBottomWidth: 1,
    borderBottomLeftRadius: radii.card,
    borderBottomRightRadius: radii.card,
    boxShadow: shadows.cardEnd,
  },
});
