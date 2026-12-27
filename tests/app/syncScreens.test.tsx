/** The sync's screens in the app as shipped: what the owner sees and taps reaches the sync. */
import { expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import App from '../../App';
import { getContainer } from '../../src/app/container';
import { keyStore, notion } from './fakeDevice';
import { DATABASE, notionHttp } from './fakeNotionHttp';

type Mocks = typeof import('../ui/reanimatedMock');

const fake = () => jest.requireActual<typeof import('./fakeDevice')>('./fakeDevice');
jest.mock('expo', () => fake().expoModule);
jest.mock('expo-file-system', () => fake().fileSystemModule);
jest.mock('expo-sqlite', () => fake().sqliteModule);
jest.mock('expo/fetch', () => fake().fetchModule);
jest.mock('expo-secure-store', () => fake().secureStoreModule);
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock(
  'react-native-worklets',
  () => jest.requireActual<Mocks>('../ui/reanimatedMock').worklets,
);
jest.mock(
  'react-native-reanimated',
  () => jest.requireActual<Mocks>('../ui/reanimatedMock').reanimated,
);

const QUESTION = 'Notion returned no tasks. Remove the 2 on this phone?';

it('the question on Backlog counts the real tasks, and Remove takes them', async () => {
  const server = notionHttp();
  notion.answer = server.answer;
  const app = await getContainer();
  keyStore.items.set('notion_key', 'made-up-key');
  await app.store.mutate(async (tx) => {
    await tx.setSetting('dataSourceId', DATABASE);
    await tx.setSetting('sync', { kind: 'read_failed' });
  });
  server.rows.set(DATABASE, ['One', 'Two']);
  await app.sync.syncNow('open');
  server.rows.set(DATABASE, []);
  await app.sync.syncNow('manual');

  await render(<App />);
  await waitFor(() => expect(screen.getByTestId('today-screen')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('tab-backlog'));
  await waitFor(() => expect(screen.getByText(QUESTION)).toBeTruthy());
  // The card takes no tap just after it appears.
  await new Promise((resolve) => setTimeout(resolve, 600));
  await fireEvent.press(screen.getByTestId('sync-remove'));

  await waitFor(() => expect(screen.queryByTestId('sync-question')).toBeNull());
  expect(await app.store.all()).toEqual([]);
});
