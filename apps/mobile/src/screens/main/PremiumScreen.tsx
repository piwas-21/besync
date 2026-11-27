/**
 * BeSync Premium Screen
 *
 * Ethical paywall: one-time passes that do not renew, no countdowns, nothing
 * pre-selected, plain close button, restore, legal links. Premium users see
 * their expiry and can pause/resume. All status comes from the server.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { useSubscription } from '../../contexts/SubscriptionContext';
import {
  PURCHASES_UNAVAILABLE_MESSAGE,
  PurchasesPackage,
  getOfferingPackages,
  isPurchasesAvailable,
  purchasePackage,
  restorePurchases,
} from '../../services/purchases';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';
import { track } from '../../services/analytics';

const formatDate = (iso: string | null): string =>
  iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '';

const errorMessage = (err: unknown): string =>
  err instanceof Error && err.message ? err.message : 'Something went wrong. Please try again.';

export const PremiumScreen: React.FC<{ navigation?: any }> = ({ navigation }) => {
  const {
    status,
    isLoading,
    loadFailed,
    isPremium,
    activationPending,
    refresh,
    syncAfterPurchase,
    activateAfterPurchase,
    retryActivation,
    pause,
    resume,
  } = useSubscription();
  // Contract: a paused pass comes back as isPremium false + isFrozen true.
  const hasPass = isPremium || !!status?.isFrozen;
  const frozenRef = useRef(false);
  frozenRef.current = !!status?.isFrozen;
  const purchasesEnabled = isPurchasesAvailable();

  const [packages, setPackages] = useState<PurchasesPackage[]>([]);
  const [offersLoading, setOffersLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOffers = useCallback(async () => {
    if (!purchasesEnabled) return;
    setOffersLoading(true);
    try {
      setPackages(await getOfferingPackages());
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setOffersLoading(false);
    }
  }, [purchasesEnabled]);

  useEffect(() => {
    if (!hasPass) loadOffers();
  }, [hasPass, loadOffers]);

  // Once per visit, and only after the status has loaded and shows no pass.
  const paywallTracked = useRef(false);
  useEffect(() => {
    if (status && !hasPass && !paywallTracked.current) {
      paywallTracked.current = true;
      track('premium_paywall_viewed');
    }
  }, [status, hasPass]);

  // Returning to the screen retries a charge the server has not confirmed yet.
  useEffect(() => {
    if (activationPending) retryActivation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const guard = async (action: () => Promise<void>, success?: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await action();
      if (success) setMessage(success);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  // The confirmed pass may be a paused one (rebuy while paused); say so instead of "active".
  const confirmedMessage = () =>
    frozenRef.current ? 'Your pass is confirmed — Premium is paused.' : 'Thank you. Your pass is active.';

  const handleBuy = (pkg: PurchasesPackage) =>
    guard(async () => {
      const outcome = await purchasePackage(pkg);
      if (outcome === 'cancelled') return; // silent
      // Charged. From here on a failure must never look like a failed purchase.
      track('premium_purchase_succeeded');
      const active = await activateAfterPurchase();
      if (active) setMessage(confirmedMessage());
    });

  const handleRestore = () =>
    guard(async () => {
      await restorePurchases();
      const next = await syncAfterPurchase();
      if (next && (next.isPremium || next.isFrozen)) setMessage('Premium restored.');
      else if (activationPending) setMessage("Still confirming your payment — we'll keep checking.");
      else setMessage('No purchases found for this account.');
    });

  const handleRetryActivation = () => guard(async () => {
    const active = await retryActivation();
    if (active) setMessage(confirmedMessage());
    else setError("We could not confirm your pass yet. You have been charged, so please try again in a moment.");
  });

  const close = () => navigation?.goBack();

  const renderPaywall = () => (
    <>
      <Text style={styles.title}>BeSync Premium</Text>
      <Text style={styles.body}>
        More daily picks and Sync Signals. One-time purchase. Does not renew.
      </Text>

      {activationPending ? (
        <>
          <Text style={styles.notice}>Payment received — activating your pass…</Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            style={styles.primaryButton}
            onPress={handleRetryActivation}
            disabled={busy}
          >
            <Text style={styles.primaryText}>Retry activation</Text>
          </TouchableOpacity>
        </>
      ) : !purchasesEnabled ? (
        <Text style={styles.notice}>{PURCHASES_UNAVAILABLE_MESSAGE}.</Text>
      ) : offersLoading ? (
        <ActivityIndicator color={COLORS.primary} style={styles.spacer} />
      ) : packages.length === 0 ? (
        <Text style={styles.notice}>No passes are available right now.</Text>
      ) : (
        packages.map((pkg) => (
          <TouchableOpacity
            key={pkg.identifier}
            style={styles.offer}
            onPress={() => handleBuy(pkg)}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`Buy ${pkg.product.title} for ${pkg.product.priceString}`}
          >
            <View style={styles.offerText}>
              <Text style={styles.offerTitle}>{pkg.product.title}</Text>
              {pkg.product.description ? (
                <Text style={styles.offerDesc}>{pkg.product.description}</Text>
              ) : null}
              <Text style={styles.offerHint}>One-time purchase. Does not renew.</Text>
            </View>
            <Text style={styles.price}>{pkg.product.priceString}</Text>
          </TouchableOpacity>
        ))
      )}

      {purchasesEnabled && (
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: busy }} onPress={handleRestore} disabled={busy} style={styles.linkButton}>
          <Text style={styles.link}>Restore purchases</Text>
        </TouchableOpacity>
      )}
    </>
  );

  const renderPremium = () => {
    if (!status) return null;
    return (
      <>
        <Text style={styles.title}>{status.isFrozen ? 'Your Premium is paused' : 'You have Premium'}</Text>
        {status.isFrozen ? (
          <Text style={styles.body}>
            Your pass is paused with {status.remainingDays ?? 0} days remaining.
          </Text>
        ) : (
          <Text style={styles.body}>
            Active until {formatDate(status.expiresAt)}. It will not renew automatically.
          </Text>
        )}
        <Text style={styles.hint}>Pauses left: {status.freezesLeft}</Text>

        {status.isFrozen ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            style={styles.primaryButton}
            onPress={() => guard(resume, 'Your pass is active again.')}
            disabled={busy}
          >
            <Text style={styles.primaryText}>Resume</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ disabled: busy || status.freezesLeft <= 0 }}
            style={styles.secondaryButton}
            onPress={() => guard(pause, 'Your pass is paused. The remaining days are kept.')}
            disabled={busy || status.freezesLeft <= 0}
          >
            <Text style={styles.secondaryText}>Pause my pass</Text>
          </TouchableOpacity>
        )}
      </>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={close} accessibilityRole="button" accessibilityLabel="Close">
          <Text style={styles.closeText}>Close</Text>
        </TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {loadFailed && !status && (
          <View style={styles.banner}>
            <Text style={styles.hint}>Couldn't check your Premium status — </Text>
            <TouchableOpacity onPress={refresh} accessibilityRole="button">
              <Text style={styles.link}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}
        {isLoading && !status ? (
          <ActivityIndicator color={COLORS.primary} style={styles.spacer} />
        ) : hasPass ? (
          renderPremium()
        ) : (
          renderPaywall()
        )}

        {busy && <ActivityIndicator color={COLORS.primary} style={styles.spacer} />}
        {message && <Text style={styles.success}>{message}</Text>}
        {error && <Text style={styles.error}>{error}</Text>}

        <View style={styles.legalRow}>
          <TouchableOpacity accessibilityRole="link" onPress={() => navigation?.navigate('Terms')}>
            <Text style={styles.link}>Terms of Service</Text>
          </TouchableOpacity>
          <Text style={styles.hint}>  ·  </Text>
          <TouchableOpacity accessibilityRole="link" onPress={() => navigation?.navigate('Privacy')}>
            <Text style={styles.link}>Privacy Policy</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { paddingTop: SPACING.xl, paddingHorizontal: SPACING.md, alignItems: 'flex-end' },
  closeText: { color: COLORS.textSecondary, fontSize: FONT_SIZES.md, padding: SPACING.sm },
  content: { padding: SPACING.lg },
  title: { color: COLORS.textPrimary, fontSize: FONT_SIZES.xxl, fontWeight: '700', marginBottom: SPACING.sm },
  body: { color: COLORS.textSecondary, fontSize: FONT_SIZES.md, marginBottom: SPACING.lg },
  hint: { color: COLORS.textMuted, fontSize: FONT_SIZES.sm },
  notice: { color: COLORS.textSecondary, fontSize: FONT_SIZES.md, marginVertical: SPACING.md },
  spacer: { marginVertical: SPACING.md },
  offer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
  },
  offerText: { flex: 1, paddingRight: SPACING.md },
  offerTitle: { color: COLORS.textPrimary, fontSize: FONT_SIZES.lg, fontWeight: '600' },
  offerDesc: { color: COLORS.textSecondary, fontSize: FONT_SIZES.sm, marginTop: SPACING.xs },
  offerHint: { color: COLORS.textMuted, fontSize: FONT_SIZES.xs, marginTop: SPACING.xs },
  price: { color: COLORS.textPrimary, fontSize: FONT_SIZES.lg, fontWeight: '600' },
  linkButton: { alignSelf: 'center', padding: SPACING.md },
  link: { color: COLORS.primaryLight, fontSize: FONT_SIZES.sm },
  primaryButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    padding: SPACING.md,
    alignItems: 'center',
    marginTop: SPACING.md,
  },
  primaryText: { color: '#FFFFFF', fontSize: FONT_SIZES.md, fontWeight: '600' },
  secondaryButton: {
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: SPACING.md,
    alignItems: 'center',
    marginTop: SPACING.md,
  },
  secondaryText: { color: COLORS.textPrimary, fontSize: FONT_SIZES.md },
  success: { color: COLORS.success, fontSize: FONT_SIZES.sm, marginTop: SPACING.md },
  error: { color: COLORS.error, fontSize: FONT_SIZES.sm, marginTop: SPACING.md },
  banner: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.md },
  legalRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: SPACING.xl },
});
