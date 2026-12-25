import { Text, View } from 'react-native';

import { Button } from '../components/Button';
import { useServices, type Services } from '../services';
import { LoadedView, NoticeLine, Section } from './parts';
import { styles } from './styles';
import { useAction } from './useAction';
import { usePermissions } from './useProofData';

type Status = Awaited<ReturnType<Services['reminders']['status']>>;
type Page = Parameters<Services['reminders']['open']>[0];

const ROWS: { page: Page; field: keyof Status; name: string }[] = [
  { page: 'notifications', field: 'notifications', name: 'Notifications' },
  { page: 'channel', field: 'channelOn', name: 'Reminder categories' },
  { page: 'exactAlarms', field: 'exactAlarms', name: 'Exact alarms' },
  { page: 'battery', field: 'batteryUnrestricted', name: 'Unrestricted battery' },
];

export function PermissionSection() {
  const { reminders } = useServices();
  const { state, reload } = usePermissions();
  const { busy, notice, run } = useAction();

  const open = (page: Page) =>
    run(async () => {
      await reminders.open(page);
      return null;
    }, "Android's settings could not be opened.");

  return (
    <Section title="Reminder permissions">
      <LoadedView
        state={state}
        name="permissions"
        failure="The permissions could not be read."
        retry={reload}
      >
        {(status) =>
          ROWS.map(({ page, field, name }) => (
            <PermissionRow
              key={page}
              page={page}
              name={name}
              on={status[field]}
              busy={busy}
              onOpen={() => void open(page)}
            />
          ))
        }
      </LoadedView>
      <NoticeLine notice={notice} testID="permissions-notice" />
      <Text style={styles.muted}>
        If you force-stop the app, reminders pause until you open it.
      </Text>
    </Section>
  );
}

interface RowProps {
  page: Page;
  name: string;
  on: boolean;
  busy: boolean;
  onOpen: () => void;
}

function PermissionRow({ page, name, on, busy, onOpen }: RowProps) {
  const summary = `${name}: ${on ? 'On' : 'Off'}`;
  return (
    <View style={styles.item}>
      <View accessible accessibilityLabel={summary} testID={`permission-${page}`}>
        <Text style={on ? styles.text : styles.error}>{summary}</Text>
        {page === 'channel' && !on ? (
          <Text style={styles.error}>{"Some reminders are turned off in Android's settings"}</Text>
        ) : null}
      </View>
      <Button
        label={on ? 'Open settings' : 'Turn on'}
        spoken={`${on ? 'Open settings' : 'Turn on'}: ${name}`}
        testID={`permission-open-${page}`}
        outline={on}
        disabled={busy}
        onPress={onOpen}
      />
    </View>
  );
}
