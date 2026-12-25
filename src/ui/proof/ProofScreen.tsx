/** The M1 proof screen (LLD §15): a plain test tool, removed at M2. */
import { ScrollView, Text } from 'react-native';

import { APP_NAME } from '../../domain/text';
import { ActionSection } from './ActionSection';
import { PermissionSection } from './PermissionSection';
import { ProblemSection } from './ProblemSection';
import { ReminderSection } from './ReminderSection';
import { SoundSection } from './SoundSection';
import { styles } from './styles';

export function ProofScreen() {
  return (
    <ScrollView contentContainerStyle={styles.page} testID="proof-screen">
      <Text accessibilityRole="header" style={styles.title}>
        {APP_NAME}
      </Text>
      <ReminderSection />
      <SoundSection />
      <ActionSection />
      <PermissionSection />
      <ProblemSection />
    </ScrollView>
  );
}
