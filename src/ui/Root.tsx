import { StyleSheet, Text, View } from 'react-native';

import { APP_NAME } from '../domain/text';

export function Root() {
  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header">{APP_NAME}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
