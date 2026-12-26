/** Asks before a pack is deleted, and names it (F-12 step 5). */
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';

import type { PackSummary } from '../../domain/packs';
import { characterText, commonText } from '../../domain/text';
import { packText } from '../../domain/textPacks';
import { useNav } from '../nav/NavContext';
import type { Sheet } from '../nav/navReducer';
import { useServices } from '../services';
import { colors, type } from '../theme/tokens';
import { useJob } from './characters/useJob';
import { usePacks } from './characters/usePacks';
import { Question } from './Question';
import { SheetFrame } from './SheetFrame';
import { useSettled } from './task/useSettled';
import { useSaving } from './useSaving';

function useDelete(pack: PackSummary) {
  const { characters } = useServices();
  const job = useJob();
  const nav = useNav();
  const settled = useSettled();
  const deleting = useRef(false);
  const [busy, setBusy] = useState(false);
  // Back and a tap beside the question do nothing while the delete runs.
  useSaving(busy);

  const cancel = () => {
    if (!deleting.current && settled()) nav.close();
  };
  const confirm = async () => {
    if (deleting.current || !settled()) return;
    deleting.current = true;
    setBusy(true);
    await job({
      call: () => characters.remove(pack.id),
      done: () => {
        nav.close();
        return packText.deleted(pack.name);
      },
    });
    // After a failure, or a delete that has not answered, both answers work again.
    deleting.current = false;
    setBusy(false);
  };
  return { busy, cancel, confirm };
}

function DeleteQuestion({ pack }: { pack: PackSummary }) {
  const { busy, cancel, confirm } = useDelete(pack);
  return (
    <Question
      body={packText.deleteBody(pack.name)}
      busy={busy}
      risky={{ label: packText.deleteConfirm, onPress: confirm, testID: 'delete-pack-confirm' }}
      safe={{ label: commonText.cancel, onPress: cancel, testID: 'delete-pack-cancel' }}
      testID="delete-pack-choices"
      title={packText.deleteTitle}
    />
  );
}

/** The pack as last read: its row is gone before the delete has answered. */
function usePack(id: string) {
  const { status, packs } = usePacks();
  const found = packs?.find((pack) => pack.id === id);
  const [kept, setKept] = useState<PackSummary>();
  if (found && found !== kept) setKept(found);
  const pack = found ?? kept;
  return { status, pack, gone: status === 'ready' && !pack };
}

export function DeletePackSheet({ sheet }: { sheet: Extract<Sheet, { k: 'deletePack' }> }) {
  const nav = useNav();
  const { status, pack, gone } = usePack(sheet.id);
  useEffect(() => {
    if (gone) nav.close();
  }, [gone, nav]);
  if (pack) return <DeleteQuestion pack={pack} />;
  return (
    <SheetFrame title={packText.deleteTitle}>
      {status !== 'error' ? (
        <ActivityIndicator accessibilityLabel={characterText.loading} color={colors.accent} />
      ) : (
        <Text accessibilityRole="alert" style={styles.problem}>
          {characterText.listFailed}
        </Text>
      )}
    </SheetFrame>
  );
}

const styles = StyleSheet.create({ problem: { ...type.body, color: colors.danger } });
