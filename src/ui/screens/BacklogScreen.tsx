/** Placeholder until the Backlog task. */
import { backlogOf } from '../../domain/rank';
import { backlogText, commonText } from '../../domain/text';
import { useTasks } from '../hooks/useTasks';
import { ScreenPlaceholder } from './ScreenPlaceholder';

export function BacklogScreen() {
  const count = backlogOf(useTasks()).length;
  const fact = count === 0 ? backlogText.empty : backlogText.summary(count);
  return <ScreenPlaceholder fact={fact} title={commonText.backlog} />;
}
