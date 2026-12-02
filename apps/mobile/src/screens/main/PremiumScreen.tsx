// design: tokens-only
/**
 * BeSync Passes (Premium)
 *
 * Ethical paywall: one-time passes that do not renew, no countdowns, nothing pre-selected, no
 * "best value", prices only from the store, plain close button, restore, legal links, and an
 * honest Free vs Premium table (T-123). Premium users see their expiry and can pause/resume. All status comes from
 * the server. T-076 restyled this screen only: the purchase, restore, activation and pause
 * handlers are unchanged.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useSubscription } from '../../contexts/SubscriptionContext';
import {
  purchasesUnavailableMessage,
  PurchasesPackage,
  getOfferingPackages,
  isPurchasesAvailable,
  purchasePackage,
  restorePurchases,
} from '../../services/purchases';
import { track } from '../../services/analytics';
import { Button, PressableScale, Text, useTheme } from '../../design';
import { formatDate as formatAppDate, t, tp, type TranslationKey } from '../../i18n';
import { PassOption } from '../../features/premium/PassOption';
import { BenefitsTable } from '../../features/premium/BenefitsTable';
import { passDaysLeft } from '../../features/premium/passDaysLeft';
import { orderPasses } from '../../features/premium/passOrder';

const formatDate = (iso: string | null): string =>
  iso ? formatAppDate(iso, { year: 'numeric', month: 'long', day: 'numeric' }) : '';

const errorMessage = (err: unknown): string =>
  err instanceof Error && err.message ? err.message : t('toast.genericError');

interface Nav {
  goBack: () => void;
  navigate: (route: 'Terms' | 'Privacy') => void;
}

function LegalLink({ label, onPress }: { label: TranslationKey; onPress: () => void }) {
  const { space } = useTheme();
  return (
    <PressableScale accessibilityRole="link" accessibilityLabel={t(label)} onPress={onPress} style={{ padding: space.xs }}>
      <Text variant="caption" color="primary" style={styles.underline}>
        {t(label)}
      </Text>
    </PressableScale>
  );
}

export const PremiumScreen: React.FC<{ navigation?: Nav }> = ({ navigation }) => {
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
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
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

  const handleRetryActivation = () => guard(async () => {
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

  const close = () => navigation?.goBack();

  const notice = (text: string) => (
    <Text variant="body" color="textSecondary" style={{ marginVertical: space.md }}>
      {text}
    </Text>
  );

  const renderPaywall = () => (
    <>
      <Text variant="title1" accessibilityRole="header">
        {t('premium.title')}
      </Text>
      <Text variant="body" color="textSecondary" style={{ marginTop: space.xs, marginBottom: space.lg }}>
        {t('premium.body')}
      </Text>

      {activationPending ? (
        <>
          {notice(t('premium.activating'))}
          <Button label={t('premium.retryActivation')} onPress={handleRetryActivation} disabled={busy} />
        </>
      ) : !purchasesEnabled ? (
        notice(`${purchasesUnavailableMessage()}.`)
      ) : offersLoading ? (
        <ActivityIndicator
          color={colors.primary}
          accessibilityLabel={t('premium.loadingOffers')}
          style={{ marginVertical: space.md }}
        />
      ) : orderedPackages.length === 0 ? (
        notice(t('premium.noOffers'))
      ) : (
        orderedPackages.map((pkg) => (
          <PassOption
            key={pkg.identifier}
            title={pkg.product.title}
            description={pkg.product.description || undefined}
            priceString={pkg.product.priceString}
            disabled={busy}
            onPress={() => handleBuy(pkg)}
          />
        ))
      )}

      <Text variant="callout" color="textSecondary" style={{ marginTop: space.sm }}>
        {t('premium.oneTime')}
      </Text>

      {purchasesEnabled && (
        <View style={[styles.centerRow, { marginTop: space.sm }]}>
          <Button label={t('premium.restore')} variant="quiet" size="sm" onPress={handleRestore} disabled={busy} />
        </View>
      )}

      <BenefitsTable />
    </>
  );

  const renderPremium = () => {
    if (!status) return null;
    return (
      <>
        <Text variant="title1" accessibilityRole="header">
          {status.isFrozen ? t('premium.paused.title') : t('premium.active.title')}
        </Text>
        <Text variant="body" color="textSecondary" style={{ marginTop: space.xs, marginBottom: space.md }}>
          {status.isFrozen
            ? tp('premium.paused.body', status.remainingDays ?? 0)
            : t('premium.active.body', { date: formatDate(status.expiresAt) })}
        </Text>
        <Text variant="caption" color="textSecondary">
          {t('premium.pausesLeft', { count: status.freezesLeft })}
        </Text>

        <View style={{ marginTop: space.lg }}>
          {status.isFrozen ? (
            <Button
              label={t('premium.resume')}
              onPress={() => guard(resume, t('premium.resumed'))}
              disabled={busy}
            />
          ) : (
            <>
              <Button
                label={t('premium.pause')}
                variant="secondary"
                onPress={() => confirmFreeze(status)}
                disabled={busy || status.freezesLeft <= 0 || passDaysLeft(status.expiresAt) <= 0}
              />
              <Text variant="caption" color="textSecondary" style={{ marginTop: space.xs }}>
                {status.freezesLeft <= 0
                  ? t('premium.pause.none')
                  : passDaysLeft(status.expiresAt) <= 0
                    ? t('premium.pause.noDays')
                    : tp('premium.pause.hint', passDaysLeft(status.expiresAt))}
              </Text>
            </>
          )}
        </View>

        <BenefitsTable />
      </>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={[styles.header, { paddingTop: space.lg, paddingHorizontal: space.md }]}>
        <Button label={t('common.close')} variant="quiet" size="sm" onPress={close} />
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
        {isLoading && !status ? (
          <ActivityIndicator color={colors.primary} style={{ marginVertical: space.md }} />
        ) : hasPass ? (
          renderPremium()
        ) : (
          renderPaywall()
        )}

        {busy && (
          <ActivityIndicator
            color={colors.primary}
            accessibilityLabel={t('premium.busy')}
            style={{ marginVertical: space.md }}
          />
        )}
        {message && (
          <Text variant="callout" color="trust" accessibilityLiveRegion="polite" style={{ marginTop: space.md }}>
            {message}
          </Text>
        )}
        {error && (
          <Text variant="callout" color="danger" accessibilityLiveRegion="polite" style={{ marginTop: space.md }}>
            {error}
          </Text>
        )}

        <View style={[styles.centerRow, { marginTop: space.xl }]}>
          <LegalLink label="premium.terms" onPress={() => navigation?.navigate('Terms')} />
          <Text variant="caption" color="textSecondary">
            ·
          </Text>
          <LegalLink label="premium.privacy" onPress={() => navigation?.navigate('Privacy')} />
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { alignItems: 'flex-end' },
  banner: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  centerRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  underline: { textDecorationLine: 'underline' },
});
