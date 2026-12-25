/** What an empty day says. */
import { memo } from 'react';
import { StyleSheet, Text } from 'react-native';

import { weekText } from '../../../domain/text';
import { colors, type } from '../../theme/tokens';
import { WeekSlice } from './WeekSlice';

function Free({ gutter, last }: { gutter: number; last: boolean }) {
  return (
    <WeekSlice endsDay gutter={gutter} last={last}>
      <Text style={styles.free}>{weekText.free}</Text>
    </WeekSlice>
  );
}

export const FreeDay = memo(Free);

const styles = StyleSheet.create({ free: { ...type.body, color: colors.muted } });
