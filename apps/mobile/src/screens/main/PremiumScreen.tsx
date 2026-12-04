// design: tokens-only
/**
 * BeSync Passes (Premium)
 *
 * Ethical paywall: one-time passes that do not renew, no countdowns, nothing pre-selected, no
 * "best value", prices only from the store, plain close button, restore, legal links, and an
 * honest Free vs Premium table (T-123). Premium users see their expiry and can pause/resume. All
 * status comes from the server. T-076 restyled this screen only: the purchase, restore,
 * activation and pause handlers are unchanged.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useSubscription } from '../../contexts/SubscriptionContext';
import {
  PurchasesPackage,
  getOfferingPackages,
  isPurchasesAvailable,
  purchasePackage,
  restorePurchases,
} from '../../services/purchases';
import { track } from '../../services/analytics';
import { Button, Text, useTheme } from '../../design';
import { t, tp } from '../../i18n';
import { PremiumFooter } from '../../features/premium/PremiumFooter';
import { useBusyGuard } from '../../features/premium/useBusyGuard';
import { PremiumPaywall } from '../../features/premium/PremiumPaywall';
import { PremiumPassStatus } from '../../features/premium/PremiumPassStatus';
import { passDaysLeft } from '../../features/premium/passDaysLeft';
import { orderPasses } from '../../features/premium/passOrder';
import { errorMessage } from '../../features/premium/premiumText';

interface Nav {
  goBack: () => void;
  navigate: (route: 'Terms' | 'Privacy') => void;
}

export const PremiumScreen: React.FC<Readonly<{ navigation?: Nav }>> = ({ navigation }) => {
  const { colors, space } = useTheme();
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
  const { busy, busyRef, message, error, setMessage, setError, guard } = useBusyGuard();
  const orderedPackages = useMemo(() => orderPasses(packages), [packages]);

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
    if (activationPending) void retryActivation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The confirmed pass may be a paused one (rebuy while paused); say so instead of "active".
  const confirmedMessage = () =>
    frozenRef.current ? t('premium.confirmedPaused') : t('premium.confirmedActive');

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
      if (next && (next.isPremium || next.isFrozen)) setMessage(t('premium.restored'));
      else if (activationPending) setMessage(t('premium.stillConfirming'));
      else setMessage(t('premium.noPurchases'));
    });

  const handleRetryActivation = () =>
    guard(async () => {
      const active = await retryActivation();
      if (active) setMessage(confirmedMessage());
      else setError(t('premium.notConfirmed'));
    });

  // A freeze spends one of a limited number: ask first, with what it holds and what is left.
  const confirmFreeze = (current: { expiresAt: string | null; freezesLeft: number }) => {
    const days = passDaysLeft(current.expiresAt);
    if (busyRef.current || current.freezesLeft <= 0 || days <= 0) return;
    Alert.alert(
      tp('premium.pause.confirmTitle', days),
      tp('premium.pause.confirmBody', current.freezesLeft),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('premium.pause.confirmAction'), onPress: () => void guard(pause, t('premium.pausedNow')) },
      ],
    );
  };

  const renderBody = () => {
    if (isLoading && !status) {
      return <ActivityIndicator color={colors.primary} style={{ marginVertical: space.md }} />;
    }
    if (hasPass) {
      if (!status) return null;
      const onResume = () => guard(resume, t('premium.resumed'));
      return <PremiumPassStatus status={status} busy={busy} onResume={onResume} onPause={confirmFreeze} />;
    }
    return (
      <PremiumPaywall
        activationPending={activationPending}
        purchasesEnabled={purchasesEnabled}
        offersLoading={offersLoading}
        packages={orderedPackages}
        busy={busy}
        onRetryActivation={handleRetryActivation}
        onBuy={handleBuy}
        onRestore={handleRestore}
      />
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={[styles.header, { paddingTop: space.lg, paddingHorizontal: space.md }]}>
        <Button label={t('common.close')} variant="quiet" size="sm" onPress={() => navigation?.goBack()} />
      </View>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: space.x4 }}>
        {loadFailed && !status && (
          <View style={[styles.banner, { marginBottom: space.md, gap: space.xs }]}>
            <Text variant="callout" color="textSecondary">
              {t('premium.statusFailed')}
            </Text>
            <Button label={t('premium.retry')} variant="quiet" size="sm" onPress={refresh} />
          </View>
        )}
        {renderBody()}

        <PremiumFooter
          busy={busy}
          message={message}
          error={error}
          onTerms={() => navigation?.navigate('Terms')}
          onPrivacy={() => navigation?.navigate('Privacy')}
        />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { alignItems: 'flex-end' },
  banner: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
});
