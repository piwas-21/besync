/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * PremiumScreen as "Passes" (T-076): order, store prices only, nothing preselected, the
 * one-time promise, what stays free, and no upsell from chats. The purchase state machine
 * itself is covered by PremiumScreen.test.tsx.
 */
import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

const mockUseSubscription = jest.fn();
jest.mock('../../../contexts/SubscriptionContext', () => ({
  useSubscription: () => mockUseSubscription(),
}));
const mockGetOfferingPackages = jest.fn();
const mockPurchasePackage = jest.fn();
jest.mock('../../../services/purchases', () => ({
  PURCHASES_UNAVAILABLE_MESSAGE: 'unavailable',
  isPurchasesAvailable: () => true,
  getOfferingPackages: (...a: unknown[]) => mockGetOfferingPackages(...a),
  purchasePackage: (...a: unknown[]) => mockPurchasePackage(...a),
  restorePurchases: jest.fn(),
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));

import { PremiumScreen } from '../PremiumScreen';
import { setLocaleForTests } from '../../../i18n';

const paywall = {
  status: { isPremium: false, isFrozen: false },
  isLoading: false,
  loadFailed: false,
  isPremium: false,
  activationPending: false,
  refresh: jest.fn(),
  syncAfterPurchase: jest.fn(),
  activateAfterPurchase: jest.fn(),
  retryActivation: jest.fn().mockResolvedValue(false),
  pause: jest.fn(),
  resume: jest.fn(),
};

const storePackage = (identifier: string, title: string, priceString: string) => ({
  identifier: `$rc_${identifier}`,
  product: { identifier, title, description: '', priceString, price: 999 },
});

describe('PremiumScreen as Passes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setLocaleForTests('en');
    mockUseSubscription.mockReturnValue(paywall);
    mockGetOfferingPackages.mockResolvedValue([]);
  });
  afterEach(() => setLocaleForTests(null));

  it('lists premium_1m then premium_3m (unknown last) with only the store price, nothing preselected', async () => {
    mockGetOfferingPackages.mockResolvedValue([
      storePackage('premium_3m', '3-month pass', '€24,99'),
      storePackage('legacy_pass', 'Old pass', '€1,00'),
      storePackage('premium_1m', '1-month pass', '€9,99'),
    ]);
    render(<PremiumScreen />);
    const options = await screen.findAllByTestId('pass-option');
    expect(options.map((o) => o.props.accessibilityLabel)).toEqual([
      'Buy 1-month pass for €9,99. One-time, does not renew.',
      'Buy 3-month pass for €24,99. One-time, does not renew.',
      'Buy Old pass for €1,00. One-time, does not renew.',
    ]);
    for (const option of options) {
      expect(option.props.accessibilityState).toMatchObject({ selected: false });
      expect(within(option).getByText('One-time. Does not renew.')).toBeTruthy();
    }
    expect(screen.getByText('€9,99')).toBeTruthy();
    expect(screen.queryByText(/best value|save \d|%|ends in|hurry/i)).toBeNull();
  });

  it('buys exactly the package that was tapped', async () => {
    mockGetOfferingPackages.mockResolvedValue([
      storePackage('premium_3m', '3-month pass', '€24,99'),
      storePackage('premium_1m', '1-month pass', '€9,99'),
    ]);
    mockPurchasePackage.mockResolvedValue('cancelled');
    render(<PremiumScreen />);
    const [first] = await screen.findAllByTestId('pass-option');
    await act(async () => {
      fireEvent.press(first!);
    });
    expect(mockPurchasePackage).toHaveBeenCalledWith(expect.objectContaining({ identifier: '$rc_premium_1m' }));
  });

  it('shows what stays free forever', async () => {
    render(<PremiumScreen />);
    const list = await screen.findByTestId('free-forever');
    for (const item of [
      'Verification',
      'Safety tools: block and report',
      'Messaging your matches',
      'Likes with notes',
      'Date planning',
    ]) {
      expect(within(list).getByText(item)).toBeTruthy();
    }
  });

  it('shows the paused pass with its remaining days and a Resume button', async () => {
    mockUseSubscription.mockReturnValue({
      ...paywall,
      status: { isPremium: false, isFrozen: true, remainingDays: 12, freezesLeft: 1, expiresAt: null },
    });
    render(<PremiumScreen />);
    expect(await screen.findByText('Your pass is paused with 12 days remaining.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeTruthy();
    expect(screen.queryByTestId('pass-option')).toBeNull();
  });
});

describe('no upsell inside chats', () => {
  const fs = require('fs') as typeof import('fs');
  const path = require('path') as typeof import('path');
  const SRC = path.resolve(__dirname, '../../..');
  const listSource = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) return e.name === '__tests__' ? [] : listSource(p);
      return /\.tsx?$/.test(e.name) ? [p] : [];
    });
  const NAVIGATES_TO_PREMIUM = /navigate\(\s*['"]Premium['"]|name:\s*['"]Premium['"]|['"]Premium['"]\s+as\s+never/;

  it('no file in features/chat (nor the chat screens) navigates to Premium', () => {
    const files = [
      ...listSource(path.join(SRC, 'features', 'chat')),
      path.join(SRC, 'screens', 'main', 'ChatScreen.tsx'),
      path.join(SRC, 'screens', 'main', 'ChatThreadScreen.tsx'),
    ];
    expect(files.length).toBeGreaterThan(5);
    const offenders = files.filter((f) => NAVIGATES_TO_PREMIUM.test(fs.readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('the scan rule catches a navigation to Premium', () => {
    expect(NAVIGATES_TO_PREMIUM.test("navigation.navigate('Premium')")).toBe(true);
    expect(NAVIGATES_TO_PREMIUM.test('navigate( "Premium" , undefined)')).toBe(true);
    expect(NAVIGATES_TO_PREMIUM.test("navigation.navigate('Settings')")).toBe(false);
  });
});
