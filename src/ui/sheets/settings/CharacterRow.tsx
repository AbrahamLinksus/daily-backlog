/** The chosen pack, and the way to change it. */
import { useEffect, useState } from 'react';

import { characterText, spokenAction } from '../../../domain/text';
import { useNav } from '../../nav/NavContext';
import { usePacks } from '../characters/usePacks';
import { ANSWER_LIMIT_MS, startLimit } from '../characters/withLimit';
import { SettingRow } from './SettingRow';

/** The chosen pack's name, or how far reading it has got. */
function useCharacterNote(): string {
  const { status, packs, chosen } = usePacks();
  const [late, setLate] = useState(false);
  const unread = chosen === undefined;
  // The list has its own limit; this one is for the choice, which may never be read.
  useEffect(
    () => (unread ? startLimit(ANSWER_LIMIT_MS, () => setLate(true)) : undefined),
    [unread],
  );
  const name = packs?.find((pack) => pack.id === chosen)?.name;
  if (name !== undefined) return name;
  const failed = status === 'error' || (unread && late);
  return failed ? characterText.listFailed : characterText.loading;
}

export function CharacterRow() {
  const nav = useNav();
  const note = useCharacterNote();
  return (
    <SettingRow
      action={{
        text: characterText.change,
        label: spokenAction(characterText.change, characterText.heading),
        // In place of Settings, as in the prototype: Close then shows Today.
        onPress: () => nav.replace({ k: 'characters' }),
        testID: 'settings-character',
      }}
      note={note}
      testID="settings-row"
      title={characterText.heading}
    />
  );
}
