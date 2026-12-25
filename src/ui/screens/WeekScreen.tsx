/** Placeholder until the Week task. */
import { commonText, longDate } from '../../domain/text';
import { useNow } from '../hooks/useNow';
import { ScreenPlaceholder } from './ScreenPlaceholder';

export function WeekScreen() {
  const now = useNow();
  return <ScreenPlaceholder fact={longDate(now.day)} title={commonText.week} />;
}
