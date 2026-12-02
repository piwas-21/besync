import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../../design';
import { setLocaleForTests } from '../../../../i18n';

const mockToast = { show: jest.fn() };
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('../../../../design', () => ({
  ...jest.requireActual('../../../../design'),
  useToast: () => mockToast,
}));

import { VisibilityToggle } from '../VisibilityToggle';

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
});
afterEach(() => setLocaleForTests(null));

const ui = (hiddenFields: string[], saveOptimistic: () => Promise<boolean>) => (
  <ThemeProvider scheme="light">
    <VisibilityToggle field="heightCm" label="Height" profile={{ hiddenFields }} saveOptimistic={saveOptimistic} />
  </ThemeProvider>
);

describe('VisibilityToggle retry', () => {
  it('rebuilds the patch from the newest profile, so a retry cannot undo a later change', async () => {
    const save = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const view = render(ui([], save));
    await act(async () => {
      fireEvent.press(screen.getByRole('switch', { name: 'Show Height on your profile' }));
    });
    expect(save).toHaveBeenLastCalledWith({ hiddenFields: ['heightCm'] });

    // Meanwhile another field was hidden (the failed change was rolled back).
    view.rerender(ui(['cannabis'], save));
    const retry = mockToast.show.mock.calls.find(([arg]) => arg.tone === 'error')![0].action.onPress;
    await act(async () => retry());
    expect(save).toHaveBeenLastCalledWith({ hiddenFields: ['cannabis', 'heightCm'] });
  });
});
