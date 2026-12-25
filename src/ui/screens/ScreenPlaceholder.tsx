/** A tab whose own task has not built it yet. It shows one live fact from the app. */
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLayout } from '../hooks/useLayout';
import { NOT_BUILT } from '../sheets/Placeholder';
import { colors, type } from '../theme/tokens';

export function ScreenPlaceholder({ title, fact }: { title: string; fact: string }) {
  const { wide, gutter } = useLayout();
  const insets = useSafeAreaInsets();
  // Side by side, the shell already keeps the panels clear of the status bar.
  const top = 24 + (wide ? 0 : insets.top);
  return (
    <ScrollView
      contentContainerStyle={[styles.page, { paddingTop: top, paddingHorizontal: gutter }]}
    >
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Text style={styles.fact}>{fact}</Text>
      <Text style={styles.note}>{NOT_BUILT}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12, paddingBottom: 24 },
  title: { ...type.title, color: colors.text },
  fact: { ...type.count, color: colors.text },
  note: { ...type.body, color: colors.muted },
});
