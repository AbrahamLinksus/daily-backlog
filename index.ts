import { registerRootComponent } from 'expo';
import { AppRegistry, AppState } from 'react-native';

import App from './App';
import { getContainer } from './src/app/container';
import { runDrainTask } from './src/app/headless';
import { startDrainTriggers } from './src/app/triggers';

registerRootComponent(App);
// Kotlin starts this task by name after a tap, with no screen (DrainService).
AppRegistry.registerHeadlessTask('BacklogDrain', () => () => runDrainTask(getContainer));
startDrainTriggers(getContainer, AppState);
