/** The backup folder and how the last backup went (US-18, F-9). */
import { useEffect, useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

import { spokenAction } from '../../../domain/text';
import { backupText } from '../../../domain/textBackup';
import { packText } from '../../../domain/textPacks';
import type { Settings } from '../../../domain/settings';
import { IGNORED } from '../../components/useOnce';
import { useSetting } from '../../hooks/useSetting';
import { useToast } from '../../nav/ToastContext';
import { useServices, type Services } from '../../services';
import { useSettled } from '../task/useSettled';
import { FolderChoice } from './folderChoice';
import { folderName } from './folderName';
import { SettingRow } from './SettingRow';

const choices = new WeakMap<Services['backup'], FolderChoice>();

function choiceOf(backup: Services['backup']): FolderChoice {
  const choice = choices.get(backup) ?? new FolderChoice(backup);
  choices.set(backup, choice);
  return choice;
}

function useChooseFolder() {
  const choice = choiceOf(useServices().backup);
  const state = useSyncExternalStore(choice.subscribe, choice.get);
  const tell = useToast();
  const settled = useSettled();
  const slow = state === 'slow';
  useEffect(() => {
    if (slow) AccessibilityInfo.announceForAccessibility(packText.slow);
  }, [slow]);
  const choose = () => {
    if (!settled()) return IGNORED;
    return void choice.choose(tell);
  };
  return { busy: state !== 'idle', slow, choose };
}

/** Nothing for a folder not read yet or not chosen. */
function lastWords(folder: string | null | undefined, last: Settings['lastBackup'] | undefined) {
  if (!folder || last === undefined) return undefined;
  if (last === null) return { text: backupText.notYet, bad: false };
  const words = last.ok ? backupText.lastSaved : backupText.lastFailed;
  return { text: words(last.day), bad: !last.ok };
}

function folderWords(folder: string | null | undefined): string {
  if (folder === undefined) return '';
  if (folder === null) return backupText.noFolder;
  return backupText.folder(folderName(folder) ?? backupText.chosenFolder);
}

export function BackupRow() {
  const folder = useSetting('backupFolderUri');
  const last = useSetting('lastBackup');
  const { busy, slow, choose } = useChooseFolder();
  const text = folder === null ? backupText.chooseFolder : backupText.changeFolder;
  return (
    <SettingRow
      action={
        folder === undefined
          ? undefined
          : {
              text,
              label: spokenAction(text, backupText.name),
              onPress: choose,
              busy,
              testID: 'settings-folder',
            }
      }
      note={folderWords(folder)}
      status={slow ? { text: packText.slow, bad: false, quiet: true } : lastWords(folder, last)}
      title={backupText.name}
    />
  );
}
