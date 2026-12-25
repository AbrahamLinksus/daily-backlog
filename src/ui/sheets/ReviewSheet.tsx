/** Placeholder until this sheet's own task. */
import { todayText } from '../../domain/text';
import type { Sheet } from '../nav/navReducer';
import { Placeholder } from './Placeholder';

export function ReviewSheet(_: { sheet: Extract<Sheet, { k: 'review' }> }) {
  return <Placeholder title={todayText.review} />;
}
