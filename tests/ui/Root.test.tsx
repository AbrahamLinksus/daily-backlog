import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';

import { Root } from '../../src/ui/Root';

describe('Root', () => {
  it('Root when mounted shows the app name', async () => {
    await render(<Root />);

    expect(screen.getByText('Daily Backlog')).toBeTruthy();
  });
});
