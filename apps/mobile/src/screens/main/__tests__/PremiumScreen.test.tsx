/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * PremiumScreen: the purchase state machine (pending activation, restore, retry, paused pass)
 * and the screen as "Passes" (T-076): order, store prices only, nothing preselected, the
 * one-time promise, what stays free, and no upsell from chats.
 */
import React from 'react';
import { Alert, type AlertButton } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

const mockUseSubscription = jest.fn();
jest.mock('../../../contexts/SubscriptionContext', () => ({
  useSubscription: () => mockUseSubscription(),
}));
const mockGetOfferingPackages = jest.fn();
const mockPurchasePackage = jest.fn();
jest.mock('../../../services/purchases', () => ({
  purchasesUnavailableMessage: () => 'unavailable',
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
const pending = { ...paywall, activationPending: true };

const storePackage = (identifier: string, title: string, priceString: string) => ({
  identifier: `$rc_${identifier}`,
  product: { identifier, title, description: '', priceString, price: 999 },
});

beforeEach(() => {
  jest.clearAllMocks();
  setLocaleForTests('en');
  mockUseSubscription.mockReturnValue(paywall);
  mockGetOfferingPackages.mockResolvedValue([]);
});
afterEach(() => setLocaleForTests(null));

describe('PremiumScreen while activation is pending', () => {
  it('keeps Restore purchases visible and enabled', async () => {
    mockUseSubscription.mockReturnValue(pending);
    render(<PremiumScreen />);
    const restore = await screen.findByText('Restore purchases');
    expect(restore).toBeTruthy();
    expect(screen.getByText('Retry activation')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restore purchases' }).props.accessibilityState?.disabled).toBeFalsy();
  });

  it('does not claim "No purchases found" when a Restore finds nothing while pending', async () => {
    const syncAfterPurchase = jest.fn().mockResolvedValue({ isPremium: false, isFrozen: false });
    mockUseSubscription.mockReturnValue({ ...pending, syncAfterPurchase });
    render(<PremiumScreen />);
    fireEvent.press(await screen.findByText('Restore purchases'));
    expect(await screen.findByText(/Still confirming your payment/)).toBeTruthy();
    expect(screen.queryByText('No purchases found for this account.')).toBeNull();
  });

  it('shows no pending notice once the marker is cleared', async () => {
    render(<PremiumScreen />);
    expect(screen.queryByText('Retry activation')).toBeNull();
    expect(await screen.findByText('Restore purchases')).toBeTruthy();
  });

  it('says the pass is paused, not active, when the confirmed pass is frozen', async () => {
    // The tapped retry stays open until the test resolves it, so the frozen status can reach the
    // screen first (as the context does) without an act() nested inside the handler (T-078).
    let resolveRetry: (active: boolean) => void = () => {};
    const retryActivation = jest
      .fn<Promise<boolean>, []>()
      .mockResolvedValueOnce(false) // the automatic check on mount
      .mockImplementationOnce(() => new Promise<boolean>((resolve) => (resolveRetry = resolve)));
    mockUseSubscription.mockReturnValue({ ...pending, retryActivation });
    const { rerender } = render(<PremiumScreen />);

    fireEvent.press(await screen.findByText('Retry activation'));
    expect(retryActivation).toHaveBeenCalledTimes(2);

    mockUseSubscription.mockReturnValue({
      ...paywall,
      retryActivation,
      status: { isPremium: false, isFrozen: true },
    });
    rerender(<PremiumScreen />);
    await act(async () => resolveRetry(true));

    expect(await screen.findByText('Your pass is confirmed — Premium is paused.')).toBeTruthy();
    expect(screen.queryByText('Thank you. Your pass is active.')).toBeNull();
  });
});

describe('PremiumScreen as Passes', () => {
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

  it('shows the Free vs Premium table and the one-time sentence, with no prices of its own', async () => {
    render(<PremiumScreen />);
    const table = await screen.findByTestId('benefits-table');
    for (const item of [
      'Daily picks',
      'Verification',
      'Block and report',
      'Messaging your matches',
      'Likes with notes',
      'Date planning',
    ]) {
      expect(within(table).getByText(item)).toBeTruthy();
    }
    expect(screen.getByLabelText('Daily picks: free 10, Premium 25')).toBeTruthy();
    expect(
      screen.getByText('Passes are paid once and never renew. There is no subscription to cancel.'),
    ).toBeTruthy();
    expect(within(table).queryByText(/[€$£]|best value/i)).toBeNull();
  });

  it('keeps the table visible for pass holders', async () => {
    mockUseSubscription.mockReturnValue({
      ...paywall,
      isPremium: true,
      status: { isPremium: true, isFrozen: false, freezesLeft: 1, expiresAt: '2030-01-01T00:00:00Z' },
    });
    render(<PremiumScreen />);
    expect(await screen.findByTestId('benefits-table')).toBeTruthy();
    expect(screen.queryByTestId('pass-option')).toBeNull();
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

describe('freezing a pass', () => {
  const inDays = (n: number) => new Date(Date.now() + n * 24 * 60 * 60 * 1000 - 1000).toISOString();
  const active = (freezesLeft: number, over: Record<string, unknown> = {}) => ({
    ...paywall,
    isPremium: true,
    status: { isPremium: true, isFrozen: false, freezesLeft, expiresAt: inDays(30), ...over },
  });

  it('names it "Freeze my pass" with a line under it saying what it does', async () => {
    mockUseSubscription.mockReturnValue(active(2));
    render(<PremiumScreen />);
    expect(await screen.findByRole('button', { name: 'Freeze my pass' })).toBeTruthy();
    expect(screen.getByText("Stops your pass's clock for up to 30 days.")).toBeTruthy();
    expect(screen.queryByText('Pause my pass')).toBeNull();
  });

  it('asks "Freeze for up to 30 days?" with the freezes left, and spends nothing until confirmed', async () => {
    const pause = jest.fn().mockResolvedValue(undefined);
    mockUseSubscription.mockReturnValue({ ...active(2), pause });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    render(<PremiumScreen />);
    fireEvent.press(await screen.findByRole('button', { name: 'Freeze my pass' }));
    expect(alert).toHaveBeenCalledWith('Freeze for up to 30 days?', 'You have 2 freezes left.', expect.any(Array));
    expect(pause).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0]![2] as AlertButton[];
    await act(async () => buttons.find((b) => b.style === 'cancel')!.onPress?.());
    expect(pause).not.toHaveBeenCalled();
    await act(async () => buttons.find((b) => b.text === 'Freeze')!.onPress?.());
    expect(pause).toHaveBeenCalledTimes(1);
    alert.mockRestore();
  });

  it('is disabled with its reason as text when no freezes are left, and never asks', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockUseSubscription.mockReturnValue(active(0));
    render(<PremiumScreen />);
    const button = await screen.findByRole('button', { name: 'Freeze my pass' });
    expect(button.props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText('No freezes left.')).toBeTruthy();
    fireEvent.press(button);
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('with no days left (no or past expiry) the freeze is disabled with the reason and never asks', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockUseSubscription.mockReturnValue(active(2, { expiresAt: null }));
    render(<PremiumScreen />);
    const button = await screen.findByRole('button', { name: 'Freeze my pass' });
    expect(button.props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText('No days left to freeze.')).toBeTruthy();
    fireEvent.press(button);
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('in Dutch, the confirm and the line read in Dutch', async () => {
    setLocaleForTests('nl');
    mockUseSubscription.mockReturnValue(active(1));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    render(<PremiumScreen />);
    fireEvent.press(await screen.findByRole('button', { name: 'Mijn pas bevriezen' }));
    expect(alert).toHaveBeenCalledWith('Bevriezen voor maximaal 30 dagen?', 'Nog 1 keer bevriezen.', expect.any(Array));
    alert.mockRestore();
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
