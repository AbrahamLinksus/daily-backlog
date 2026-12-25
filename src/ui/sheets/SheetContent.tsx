/** Which file draws which sheet (LLD §9.2). */
import type { Sheet } from '../nav/navReducer';
import { AddSheet } from './AddSheet';
import { CharacterSheet } from './CharacterSheet';
import { ConnectSheet } from './ConnectSheet';
import { DeletePackSheet } from './DeletePackSheet';
import { DeleteSheet } from './DeleteSheet';
import { PickSheet } from './PickSheet';
import { PlanSheet } from './PlanSheet';
import { ReminderSetupSheet } from './ReminderSetupSheet';
import { RestoreSheet } from './RestoreSheet';
import { ReviewSheet } from './ReviewSheet';
import { SettingsSheet } from './SettingsSheet';
import { TaskSheet } from './TaskSheet';

/** Each kind's own sheet type, which is what lets a lookup by kind be typed. */
type ByKind = { [K in Sheet['k']]: Extract<Sheet, { k: K }> };
type Draw = { [K in keyof ByKind]: (sheet: ByKind[K]) => React.JSX.Element };

const DRAW: Draw = {
  add: () => <AddSheet />,
  pick: (sheet) => <PickSheet sheet={sheet} />,
  task: (sheet) => <TaskSheet sheet={sheet} />,
  delete: (sheet) => <DeleteSheet sheet={sheet} />,
  review: (sheet) => <ReviewSheet sheet={sheet} />,
  plan: () => <PlanSheet />,
  settings: () => <SettingsSheet />,
  characters: () => <CharacterSheet />,
  deletePack: (sheet) => <DeletePackSheet sheet={sheet} />,
  connect: () => <ConnectSheet />,
  reminderSetup: () => <ReminderSetupSheet />,
  restore: () => <RestoreSheet />,
};

const draw = <K extends keyof ByKind>(kind: K, sheet: ByKind[K]) => DRAW[kind](sheet);

export function SheetContent({ sheet }: { sheet: Sheet }) {
  return draw(sheet.k, sheet);
}
