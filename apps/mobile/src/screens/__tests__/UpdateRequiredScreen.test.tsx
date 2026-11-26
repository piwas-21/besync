import React from 'react';
import { Linking, Platform } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { UpdateRequiredScreen } from '../UpdateRequiredScreen';

const setOS = (os: string) => {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
};
const originalOS = Platform.OS;

let openURL: jest.SpyInstance;
beforeEach(() => {
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
  delete process.env.EXPO_PUBLIC_IOS_APP_STORE_ID;
});
afterEach(() => {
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
    await new Promise((r) => setImmediate(r));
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

  it('shows no button on web', () => {
    setOS('web');
    render(<UpdateRequiredScreen />);
    expect(screen.getByText('Please update BeSync to continue.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
