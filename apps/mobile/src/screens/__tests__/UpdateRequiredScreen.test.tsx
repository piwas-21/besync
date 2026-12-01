import React from 'react';
import { Linking, Platform } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { UpdateRequiredScreen } from '../UpdateRequiredScreen';
import { ThemeContext } from '../../design/ThemeContext';
import { createTheme } from '../../design';
import { setLocaleForTests } from '../../i18n';

const setOS = (os: string) => {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
};
const originalOS = Platform.OS;

let openURL: jest.SpyInstance;
beforeEach(() => {
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
  delete process.env.EXPO_PUBLIC_IOS_APP_STORE_ID;
  setLocaleForTests('en');
});
afterEach(() => {
  setLocaleForTests(null);
  openURL.mockRestore();
  setOS(originalOS);
});

describe('UpdateRequiredScreen', () => {
  it('shows the message and a labelled button on android, opening market://', () => {
    setOS('android');
    render(<UpdateRequiredScreen />);
    expect(screen.getByText('Please update BeSync to continue.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Update BeSync' }));
    expect(openURL).toHaveBeenCalledWith('market://details?id=app.besync.mobile');
  });

  it('falls back to the https Play URL when market:// fails', async () => {
    setOS('android');
    openURL.mockRejectedValueOnce(new Error('no handler'));
    render(<UpdateRequiredScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Update BeSync' }));
    await new Promise<void>((r) => setImmediate(() => r()));
    expect(openURL).toHaveBeenLastCalledWith(
      'https://play.google.com/store/apps/details?id=app.besync.mobile'
    );
  });

  it('opens the App Store search on iOS without an id', () => {
    setOS('ios');
    render(<UpdateRequiredScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Update BeSync' }));
    expect(openURL).toHaveBeenCalledWith('https://apps.apple.com/search?term=BeSync');
  });

  it('opens the App Store page on iOS when EXPO_PUBLIC_IOS_APP_STORE_ID is set', () => {
    setOS('ios');
    process.env.EXPO_PUBLIC_IOS_APP_STORE_ID = '12345';
    render(<UpdateRequiredScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Update BeSync' }));
    expect(openURL).toHaveBeenCalledWith('https://apps.apple.com/app/id12345');
  });

  it('renders in Dutch with a header and a working store button', () => {
    setOS('android');
    setLocaleForTests('nl');
    render(<UpdateRequiredScreen />);
    expect(screen.getByRole('header', { name: 'Update vereist' })).toBeTruthy();
    expect(screen.getByText('Werk BeSync bij om verder te gaan.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'BeSync bijwerken' }));
    expect(openURL).toHaveBeenCalledWith('market://details?id=app.besync.mobile');
  });

  it.each(['light', 'dark'] as const)('paints the %s theme background', (scheme) => {
    setOS('android');
    const theme = createTheme(scheme, false);
    render(
      <ThemeContext.Provider value={theme}>
        <UpdateRequiredScreen />
      </ThemeContext.Provider>,
    );
    expect(screen.getByTestId('update-required-screen').props.style).toMatchObject({ backgroundColor: theme.colors.bg });
  });

  it('shows a Reload button on web that reloads the page', () => {
    setOS('web');
    const reload = jest.fn();
    const original = window.location;
    Object.defineProperty(window, 'location', { configurable: true, value: { reload } });
    try {
      render(<UpdateRequiredScreen />);
      expect(screen.getByText('Please update BeSync to continue.')).toBeTruthy();
      fireEvent.press(screen.getByRole('button', { name: 'Reload BeSync' }));
      expect(reload).toHaveBeenCalledTimes(1);
      expect(openURL).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, 'location', { configurable: true, value: original });
    }
  });
});
