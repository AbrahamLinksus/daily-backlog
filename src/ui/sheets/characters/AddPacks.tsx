/** Make a pack and Import a pack (F-12 steps 2 and 3). */
import { StyleSheet, View } from 'react-native';

import { NotAPackError } from '../../../domain/errors';
import { saveFailedText } from '../../../domain/text';
import { packText } from '../../../domain/textPacks';
import { Button } from '../../components/Button';
import { useServices } from '../../services';
import { useSettled } from '../task/useSettled';
import { useStacked } from '../task/useStacked';
import { holding, isRunning } from './running';
import { useJob, usePick } from './useJob';
import { useToast } from '../../nav/ToastContext';

/** A file that added a pack, with how many of its sounds were left out. */
function addedWords({ pack, soundsDropped }: { pack: { name: string }; soundsDropped: number }) {
  const added = packText.added(pack.name);
  return soundsDropped > 0 ? `${added}. ${packText.soundsDropped(soundsDropped)}` : added;
}

export function AddPacks({ reload }: { reload: () => Promise<void> }) {
  const { characters, pickers } = useServices();
  const job = useJob();
  const pick = usePick();
  const settled = useSettled();
  const stacked = useStacked();
  const show = useToast();
  const cell = !stacked && styles.half;

  const make = async () => {
    if (!settled()) return;
    if (isRunning(characters, 'make')) return show(packText.slow);
    await job({
      call: () => holding(characters, 'make', characters.make()),
      done: () => packText.made,
      after: reload,
    });
  };
  const importPack = async () => {
    if (isRunning(characters, 'import')) return show(packText.slow);
    const uri = await pick(() => pickers.pickPackFile(), packText.notAPack);
    if (!uri) return;
    await job({
      call: () => holding(characters, 'import', characters.importFile(uri)),
      done: addedWords,
      failed: (error) => (error instanceof NotAPackError ? packText.notAPack : saveFailedText),
      after: reload,
    });
  };

  return (
    <View style={stacked ? styles.column : styles.row}>
      <View style={cell}>
        <Button label={packText.make} onPress={make} outline snug={stacked} testID="pack-make" />
      </View>
      <View style={cell}>
        <Button
          label={packText.import}
          onPress={importPack}
          outline
          snug={stacked}
          testID="pack-import"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  column: { gap: 10 },
  half: { flex: 1 },
});
