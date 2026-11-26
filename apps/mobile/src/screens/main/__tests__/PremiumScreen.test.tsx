import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

const mockUseSubscription = jest.fn();
jest.mock('../../../contexts/SubscriptionContext', () => ({
  useSubscription: () => mockUseSubscription(),
}));
jest.mock('../../../services/purchases', () => ({
  PURCHASES_UNAVAILABLE_MESSAGE: 'unavailable',
  isPurchasesAvailable: () => true,
  getOfferingPackages: jest.fn().mockResolvedValue([]),
  purchasePackage: jest.fn(),
  restorePurchases: jest.fn(),
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));

import { PremiumScreen } from '../PremiumScreen';

const base = {
  status: { isPremium: false, isFrozen: false },
  isLoading: false,
  loadFailed: false,
  isPremium: false,
  activationPending: true,
  refresh: jest.fn(),
  syncAfterPurchase: jest.fn(),
  activateAfterPurchase: jest.fn(),
  retryActivation: jest.fn().mockResolvedValue(false),
  pause: jest.fn(),
  resume: jest.fn(),
};

describe('PremiumScreen while activation is pending', () => {
  it('keeps Restore purchases visible and enabled', async () => {
    mockUseSubscription.mockReturnValue(base);
    render(<PremiumScreen />);
    const restore = await screen.findByText('Restore purchases');
    expect(restore).toBeTruthy();
    expect(screen.getByText('Retry activation')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restore purchases' }).props.accessibilityState?.disabled).toBeFalsy();
  });

  it('does not claim "No purchases found" when a Restore finds nothing while pending', async () => {
    const syncAfterPurchase = jest.fn().mockResolvedValue({ isPremium: false, isFrozen: false });
    mockUseSubscription.mockReturnValue({ ...base, syncAfterPurchase });
    render(<PremiumScreen />);
    fireEvent.press(await screen.findByText('Restore purchases'));
    expect(await screen.findByText(/Still confirming your payment/)).toBeTruthy();
    expect(screen.queryByText('No purchases found for this account.')).toBeNull();
  });

  it('shows no pending notice once the marker is cleared', async () => {
    mockUseSubscription.mockReturnValue({ ...base, activationPending: false });
    render(<PremiumScreen />);
    expect(screen.queryByText('Retry activation')).toBeNull();
    expect(await screen.findByText('Restore purchases')).toBeTruthy();
  });
});
