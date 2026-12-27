/** Restore from a backup file (US-18, F-9, LLD §10.4). The work is in `restore/session.ts`. */
import { StyleSheet, Text } from 'react-native';

import { restoreText } from '../../domain/textBackup';
import { packText } from '../../domain/textPacks';
import { Button } from '../components/Button';
import { IGNORED } from '../components/useOnce';
import { colors, type } from '../theme/tokens';
import { Chosen } from './restore/Chosen';
import type { RestoreState } from './restore/state';
import { useRestore } from './restore/useRestore';
import { SheetFrame } from './SheetFrame';
import { useSettled } from './task/useSettled';

function ChooseFile({ busy, choose }: { busy: boolean; choose: () => void }) {
  const settled = useSettled();
  return (
    <Button
      busy={busy}
      label={restoreText.chooseFile}
      onPress={() => (settled() ? choose() : IGNORED)}
      snug
      testID="restore-choose"
    />
  );
}

/** Before a file is shown. A file that is slow to read can be given up for another one. */
function Before({
  state,
  choose,
}: {
  state: Extract<RestoreState, { k: 'start' | 'reading' }>;
  choose: () => void;
}) {
  if (state.k === 'reading') {
    return (
      <>
        <Text style={styles.words}>{restoreText.reading}</Text>
        {state.slow ? (
          <>
            <Text style={styles.words}>{packText.slow}</Text>
            <ChooseFile busy={false} choose={choose} />
          </>
        ) : null}
      </>
    );
  }
  return (
    <>
      <Text style={styles.note}>{restoreText.note}</Text>
      {state.error === null ? null : <Text style={styles.bad}>{state.error}</Text>}
      <ChooseFile busy={state.picking} choose={choose} />
    </>
  );
}

export function RestoreSheet() {
  const { state, choose, confirm } = useRestore();
  return (
    <SheetFrame title={restoreText.heading}>
      {state.k === 'start' || state.k === 'reading' ? (
        <Before choose={choose} state={state} />
      ) : (
        <Chosen confirm={confirm} state={state} />
      )}
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  words: { ...type.body, color: colors.text },
  note: { ...type.body, color: colors.muted },
  bad: { ...type.body, color: colors.danger },
});
