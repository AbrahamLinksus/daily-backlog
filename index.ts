import { registerRootComponent } from 'expo';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { AppRegistry, AppState } from 'react-native';

import App from './App';
import { startBackgroundTask } from './src/app/background';
import { getContainer } from './src/app/container';
import { runDrainTask } from './src/app/headless';
import { startDrainTriggers } from './src/app/triggers';

registerRootComponent(App);
// Kotlin starts this task by name after a tap, with no screen (DrainService).
AppRegistry.registerHeadlessTask('BacklogDrain', () => () => runDrainTask(getContainer));
startDrainTriggers(getContainer, AppState);
startBackgroundTask(getContainer, TaskManager, BackgroundTask);
