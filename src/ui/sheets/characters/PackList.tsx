/** Every pack, with the chosen one marked. The Crew stays there when the list cannot be read. */
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { CREW_SUMMARY } from '../../../domain/packs';
import { characterText, commonText } from '../../../domain/text';
import { Button } from '../../components/Button';
import { DOUBLE_TAP_MS } from '../../components/useOnce';
import { colors, type } from '../../theme/tokens';
import { PackRow } from './PackRow';
import type { usePacks } from './usePacks';
import { useSelectPack } from './useSelectPack';

/** False at first: the second tap of the tap that opened the sheet must not choose a pack. */
function useSettled() {
  const settled = useRef(false);
  useEffect(() => {
    const timer = setTimeout(() => (settled.current = true), DOUBLE_TAP_MS);
    return () => clearTimeout(timer);
  }, []);
  return settled;
}

function Spinner() {
  return <ActivityIndicator accessibilityLabel={characterText.loading} color={colors.accent} />;
}

/** The message and Try again, with a spinner while it tries. */
function ListProblem({ reload }: { reload: () => Promise<void> }) {
  const [retrying, setRetrying] = useState(false);
  const retry = async () => {
    setRetrying(true);
    await reload();
    setRetrying(false);
  };
  if (retrying) return <Spinner />;
  return (
    <View style={styles.problem}>
      <Text accessibilityRole="alert" style={styles.problemText}>
        {characterText.listFailed}
      </Text>
      <Button label={commonText.tryAgain} onPress={retry} outline snug testID="packs-retry" />
    </View>
  );
}

export function PackList({ status, packs, chosen, reload }: ReturnType<typeof usePacks>) {
  const { select, switching } = useSelectPack(reload);
  const settled = useSettled();
  if (status === 'loading') return <Spinner />;
  return (
    <>
      {status === 'error' ? <ListProblem reload={reload} /> : null}
      <View
        accessibilityLabel={characterText.packList}
        accessibilityRole="radiogroup"
        style={styles.list}
      >
        {(packs ?? [CREW_SUMMARY]).map((pack) => (
          <PackRow
            busy={switching}
            chosen={pack.id === chosen}
            key={pack.id}
            onPress={async () => {
              if (settled.current) await select(pack.id);
            }}
            pack={pack}
          />
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  problem: { gap: 8 },
  problemText: { ...type.body, color: colors.danger },
});
