/** Save pack as a file, and Delete pack, which asks first (F-12 steps 4 and 5). */
import { StyleSheet, Text } from 'react-native';

import { NothingToSaveError } from '../../../domain/errors';
import type { PackSummary } from '../../../domain/packs';
import { saveFailedText } from '../../../domain/text';
import { packText } from '../../../domain/textPacks';
import { Button } from '../../components/Button';
import { Press } from '../../components/Press';
import { useNav } from '../../nav/NavContext';
import { useToast } from '../../nav/ToastContext';
import { useServices } from '../../services';
import { colors, type } from '../../theme/tokens';
import { useSettled } from '../task/useSettled';
import { holding, isRunning } from './running';
import { STATES } from './states';
import { useJob, usePick } from './useJob';

const saveProblem = (error: unknown) =>
  error instanceof NothingToSaveError ? packText.nothingToSave : saveFailedText;

function useSave(packId: string, commitName: () => void) {
  const { characters, pickers } = useServices();
  const show = useToast();
  const job = useJob();
  const pick = usePick();
  const settled = useSettled();
  /** No state has a picture or a sound of its own. The service refuses such a pack too. */
  const empty = () =>
    STATES.every(
      (state) =>
        characters.artFor(packId, state).kind === 'crew' &&
        characters.soundFor(packId, state) === null,
    );
  return async () => {
    if (!settled()) return;
    if (isRunning(characters, 'save')) return show(packText.saveSlow);
    if (empty()) return show(packText.nothingToSave);
    // Asked for first, so that the file carries the name just typed.
    commitName();
    const folder = await pick(() => pickers.pickFolder(), saveFailedText);
    if (!folder) return;
    await job({
      call: () => holding(characters, 'save', characters.exportFile(packId, folder)),
      done: () => packText.saved,
      failed: saveProblem,
      slow: packText.saveSlow,
      sheetOnly: true,
    });
  };
}

export function PackActions({ pack, commitName }: { pack: PackSummary; commitName: () => void }) {
  const nav = useNav();
  const settled = useSettled();
  const save = useSave(pack.id, commitName);
  const ask = () => {
    if (!settled()) return;
    commitName();
    nav.open({ k: 'deletePack', id: pack.id });
  };
  return (
    <>
      <Button label={packText.saveAsFile} onPress={save} outline snug testID="pack-save" />
      <Press face={styles.delete} label={packText.delete} onPress={ask} testID="pack-delete">
        <Text style={styles.deleteText}>{packText.delete}</Text>
      </Press>
    </>
  );
}

const styles = StyleSheet.create({
  delete: { minHeight: 44, paddingHorizontal: 8 },
  deleteText: { ...type.button, color: colors.danger, textDecorationLine: 'underline' },
});
