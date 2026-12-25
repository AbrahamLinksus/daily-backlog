/** Placeholder until this sheet's own task. */
import type { Sheet } from '../nav/navReducer';
import { Placeholder } from './Placeholder';

export function DeletePackSheet(_: { sheet: Extract<Sheet, { k: 'deletePack' }> }) {
  return <Placeholder title="Delete this pack?" />;
}
