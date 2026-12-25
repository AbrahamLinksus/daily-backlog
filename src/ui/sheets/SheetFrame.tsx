/** A sheet's heading and Close, then its content. A screen reader starts at the heading. */
import { useContext, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { commonText } from '../../domain/text';
import { Press } from '../components/Press';
import { useNav } from '../nav/NavContext';
import { colors, LARGE_TEXT, radii, type } from '../theme/tokens';
import { SheetLeave } from './SheetContext';
import { useHeadingFocus } from './useHeadingFocus';

interface Props {
  title: string;
  /** False for a sheet with its own way out, as Delete has with Cancel. */
  close?: boolean;
  children?: ReactNode;
}

export function SheetFrame({ title, close = true, children }: Props) {
  const nav = useNav();
  const leave = useContext(SheetLeave);
  const heading = useHeadingFocus();
  // Decided here and not by `flexWrap`, which Android can measure one line short (see TabBar).
  const large = useWindowDimensions().fontScale >= LARGE_TEXT;
  return (
    <>
      <View style={large ? styles.stacked : styles.header} testID="sheet-header">
        <Text
          accessibilityRole="header"
          accessible
          ref={heading}
          style={[styles.title, !large && styles.beside]}
        >
          {title}
        </Text>
        {close ? (
          <Press
            face={styles.close}
            label={commonText.close}
            onPress={leave ?? nav.close}
            style={styles.end}
            testID="sheet-close"
          >
            <Text style={styles.closeText}>{commonText.close}</Text>
          </Press>
        ) : null}
      </View>
      {children}
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', gap: 12 },
  /** With large text the heading has the whole line and Close goes below it. */
  stacked: { gap: 12 },
  title: { ...type.title, color: colors.text },
  beside: { flex: 1 },
  end: { alignSelf: 'flex-end' },
  close: { paddingHorizontal: 8, borderRadius: radii.button },
  closeText: { ...type.count, color: colors.accent, textDecorationLine: 'underline' },
});
