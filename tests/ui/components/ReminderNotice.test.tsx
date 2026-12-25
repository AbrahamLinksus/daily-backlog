import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { ReminderNotice } from '../../../src/ui/components/ReminderNotice';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('ReminderNotice', () => {
  it('ReminderNotice shows its line and says it once', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    announce.mockClear();
    const line = <ReminderNotice message="Not up to date." onLayout={() => undefined} />;
    const view = await render(line);

    await view.rerender(<ReminderNotice message="Not up to date." onLayout={() => undefined} />);

    expect(screen.getByText('Not up to date.')).toBeTruthy();
    expect(announce.mock.calls).toEqual([['Not up to date.']]);
  });
});
