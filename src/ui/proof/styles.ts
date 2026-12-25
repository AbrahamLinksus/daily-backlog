import { StyleSheet } from 'react-native';

import { colors } from '../theme/tokens';

export const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: 20, gap: 16 },
  title: { color: colors.text, fontSize: 34, fontWeight: '800' },
  card: { backgroundColor: colors.card, borderRadius: 26, padding: 16, gap: 12 },
  heading: { color: colors.text, fontSize: 19, fontWeight: '700' },
  text: { color: colors.text, fontSize: 16 },
  muted: { color: colors.muted, fontSize: 16 },
  error: { color: colors.danger, fontSize: 16 },
  /** Takes back the card's gap while there is nothing to say. */
  noNotice: { marginTop: -12 },
  row: { flexDirection: 'row', gap: 8 },
  cell: { flex: 1 },
  item: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12, gap: 8 },
});
