/** Hiding task names on the widget, and asking the launcher to add it. */
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { widgetSettingsText } from '../../../domain/textReminders';
import { useServices, type Services } from '../../services';
import { SettingRow } from './SettingRow';
import { SwitchSettingRow } from './SwitchSettingRow';

/** The last answer of each launcher, so that Settings opened again does not grow a row late. */
const lastAnswer = new WeakMap<Services['widget'], boolean>();

/**
 * False until the launcher has said it can add the widget. Asked again on each return, as the
 * default launcher can be changed meanwhile.
 */
function useCanPin(): boolean {
  const { widget } = useServices();
  const [can, setCan] = useState(() => lastAnswer.get(widget) ?? false);
  useEffect(() => {
    let live = true;
    const ask = () =>
      void widget.canPin().then(
        (answer) => {
          lastAnswer.set(widget, answer);
          if (live) setCan(answer);
        },
        // No answer is a no: the widget is still in Android's own list.
        () => undefined,
      );
    ask();
    const returned = AppState.addEventListener('change', (next) => {
      if (next === 'active') ask();
    });
    return () => {
      live = false;
      returned.remove();
    };
  }, [widget]);
  return can;
}

function AddWidgetRow() {
  const { widget } = useServices();
  const [refused, setRefused] = useState(false);
  const add = async () => {
    const asked = await widget.requestPin().catch(() => false);
    setRefused(!asked);
  };
  return (
    <SettingRow
      action={{
        text: widgetSettingsText.add,
        label: widgetSettingsText.addWidget,
        onPress: add,
        testID: 'settings-add-widget',
      }}
      note={refused ? widgetSettingsText.addByHand : widgetSettingsText.addWidgetNote}
      title={widgetSettingsText.addWidget}
    />
  );
}

export function WidgetRows() {
  const canPin = useCanPin();
  return (
    <>
      <SwitchSettingRow setting="hideNamesOnWidget" />
      {/* Last in the sheet, so that no row moves down when it appears. */}
      {canPin ? <AddWidgetRow /> : null}
    </>
  );
}
