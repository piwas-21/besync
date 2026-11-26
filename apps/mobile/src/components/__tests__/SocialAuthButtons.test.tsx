import React from 'react';
import { render, screen } from '@testing-library/react-native';

jest.mock('../../services/socialAuth', () => ({
  isGoogleConfigured: () => false,
  isAppleAvailable: async () => true,
  signInWithProvider: jest.fn(),
  prefetchSocialNonce: jest.fn(async () => undefined),
  NONCE_MAX_AGE_MS: 240000,
}));
jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationButton: () => null,
  AppleAuthenticationButtonType: { CONTINUE: 1 },
  AppleAuthenticationButtonStyle: { WHITE: 0 },
}));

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
