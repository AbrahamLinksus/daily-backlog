import { StyleSheet, Text, View } from 'react-native';

import { backlogText } from '../../../domain/text';
import { Button } from '../../components/Button';
import { colors, radii, shadows, type } from '../../theme/tokens';

export function EmptyBacklog({ gutter, onAdd }: { gutter: number; onAdd: () => void }) {
  return (
    <View style={[styles.card, { marginHorizontal: gutter }]} testID="backlog-empty">
      <Text accessibilityRole="header" style={styles.title}>
        {backlogText.empty}
      </Text>
      <Button label={backlogText.addFirst} onPress={onAdd} testID="backlog-add" snug />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: 16,
    paddingVertical: 40,
    paddingHorizontal: 30,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.edge,
    borderRadius: radii.card,
    boxShadow: shadows.card,
  },
  title: { ...type.title, color: colors.text, textAlign: 'center' },
});
