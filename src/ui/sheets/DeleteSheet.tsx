/** Placeholder until this sheet's own task. */
import { deleteText } from '../../domain/text';
import type { Sheet } from '../nav/navReducer';
import { Placeholder } from './Placeholder';

export function DeleteSheet(_: { sheet: Extract<Sheet, { k: 'delete' }> }) {
  return <Placeholder title={deleteText.title} />;
}
