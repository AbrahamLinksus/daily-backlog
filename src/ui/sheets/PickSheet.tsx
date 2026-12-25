/** Placeholder until this sheet's own task. */
import { commonText } from '../../domain/text';
import type { Sheet } from '../nav/navReducer';
import { Placeholder } from './Placeholder';

export function PickSheet(_: { sheet: Extract<Sheet, { k: 'pick' }> }) {
  return <Placeholder title={commonText.pickDay} />;
}
