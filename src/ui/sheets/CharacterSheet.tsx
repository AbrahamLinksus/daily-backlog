/** Choose whose pictures Today shows, and make and edit packs (US-14, US-28, US-29, F-12). */
import { useRef } from 'react';

import { CREW_SUMMARY } from '../../domain/packs';
import { characterText } from '../../domain/text';
import { AddPacks } from './characters/AddPacks';
import { PackEditor } from './characters/PackEditor';
import { PackList } from './characters/PackList';
import { PickerOpen, useLateResults } from './characters/useJob';
import { usePacks } from './characters/usePacks';
import { useStopSound } from './characters/useStopSound';
import { SheetFrame } from './SheetFrame';

export function CharacterSheet() {
  const list = usePacks();
  const stopSound = useStopSound();
  useLateResults();
  const picking = useRef(false);
  // The Crew needs no rows, so its sounds can be played when the list cannot be read.
  const known = list.status === 'loading' ? [] : (list.packs ?? [CREW_SUMMARY]);
  const chosen = known.find((pack) => pack.id === list.chosen);
  return (
    <PickerOpen.Provider value={picking}>
      <SheetFrame title={characterText.heading}>
        <PackList {...list} />
        {list.status === 'loading' ? null : <AddPacks reload={list.reload} />}
        {chosen ? (
          <PackEditor key={chosen.id} pack={chosen} reload={list.reload} stopSound={stopSound} />
        ) : null}
      </SheetFrame>
    </PickerOpen.Provider>
  );
}
