/** A sheet whose own task has not built it yet. */
import { StyleSheet, Text } from 'react-native';

import { colors, type } from '../theme/tokens';
import { SheetFrame } from './SheetFrame';

export const NOT_BUILT = 'Not built yet.';

export function Placeholder({ title }: { title: string }) {
  return (
    <SheetFrame title={title}>
      <Text style={styles.note}>{NOT_BUILT}</Text>
    </SheetFrame>
  );
}

const styles = StyleSheet.create({ note: { ...type.body, color: colors.muted } });
