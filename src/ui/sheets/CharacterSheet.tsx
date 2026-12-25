/** Choose whose pictures Today shows (US-14, F-12 step 1). */
import { characterText } from '../../domain/text';
import { PackList } from './characters/PackList';
import { SheetFrame } from './SheetFrame';

export function CharacterSheet() {
  return (
    <SheetFrame title={characterText.heading}>
      <PackList />
    </SheetFrame>
  );
}
