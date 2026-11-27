import React from 'react';
import { render, screen } from '@testing-library/react-native';

jest.mock('../../services/socialAuth', () => ({
  isGoogleConfigured: () => false,
  isAppleAvailable: async () => true,
  signInWithProvider: jest.fn(),
  prefetchSocialNonce: jest.fn(async () => undefined),
  registerSocialNonceSurface: jest.fn(() => jest.fn()),
  NONCE_REFRESH_MS: 60000,
  setSocialNonceOwner: jest.fn(),
}));
jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationButton: () => null,
  AppleAuthenticationButtonType: { CONTINUE: 1 },
  AppleAuthenticationButtonStyle: { WHITE: 0 },
}));

import { prefetchSocialNonce, registerSocialNonceSurface } from '../../services/socialAuth';
import { SocialAuthButtons } from '../SocialAuthButtons';

jest.setTimeout(20000);

describe('Apple button wrapper accessibility', () => {
  it('exposes disabled state matching the pointer-events guard', async () => {
    const { rerender } = render(<SocialAuthButtons onCredential={jest.fn()} onError={jest.fn()} />);
    const enabled = await screen.findByTestId('apple-sign-in-wrapper', {}, { timeout: 8000 });
    expect(enabled.props.accessibilityState).toEqual({ disabled: false });
    expect(enabled.props.pointerEvents).toBe('auto');

    rerender(<SocialAuthButtons disabled onCredential={jest.fn()} onError={jest.fn()} />);
    const disabled = screen.getByTestId('apple-sign-in-wrapper');
    expect(disabled.props.accessibilityState).toEqual({ disabled: true });
    expect(disabled.props.pointerEvents).toBe('none');
  });
});

describe('nonce prefetch', () => {
  it('prefetches on mount and refreshes every 60 seconds until unmount', () => {
    jest.useFakeTimers();
    try {
      (prefetchSocialNonce as jest.Mock).mockClear();
      const { unmount } = render(<SocialAuthButtons purpose="delete" onCredential={jest.fn()} onError={jest.fn()} />);
      expect(prefetchSocialNonce).toHaveBeenCalledWith('delete');
      expect(prefetchSocialNonce).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(60_000);
      expect(prefetchSocialNonce).toHaveBeenCalledTimes(2);
      unmount();
      jest.advanceTimersByTime(120_000);
      expect(prefetchSocialNonce).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('registers its purpose while mounted and unregisters on unmount', () => {
    const unregister = jest.fn();
    (registerSocialNonceSurface as jest.Mock).mockClear().mockReturnValueOnce(unregister);
    const { unmount } = render(<SocialAuthButtons purpose="link" onCredential={jest.fn()} onError={jest.fn()} />);
    expect(registerSocialNonceSurface).toHaveBeenCalledWith('link');
    expect(unregister).not.toHaveBeenCalled();
    unmount();
    expect(unregister).toHaveBeenCalledTimes(1);
  });
});
