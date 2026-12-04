// design: tokens-only
/** The ethical paywall body: one-time passes, restore, and the honest Free vs Premium table. */
import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { purchasesUnavailableMessage, type PurchasesPackage } from '../../services/purchases';
import { Button, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { PassOption } from './PassOption';
import { BenefitsTable } from './BenefitsTable';

type PaywallProps = Readonly<{
  activationPending: boolean;
  purchasesEnabled: boolean;
  offersLoading: boolean;
  packages: readonly PurchasesPackage[];
  busy: boolean;
  onRetryActivation: () => void;
  onBuy: (pkg: PurchasesPackage) => void;
  onRestore: () => void;
}>;

function Notice({ text }: Readonly<{ text: string }>) {
  const { space } = useTheme();
  return (
    <Text variant="body" color="textSecondary" style={{ marginVertical: space.md }}>
      {text}
    </Text>
  );
}

function PassOffers({
  activationPending,
  purchasesEnabled,
  offersLoading,
  packages,
  busy,
  onRetryActivation,
  onBuy,
}: Readonly<Omit<PaywallProps, 'onRestore'>>) {
  const { colors, space } = useTheme();
  if (activationPending) {
    return (
      <>
        <Notice text={t('premium.activating')} />
        <Button label={t('premium.retryActivation')} onPress={onRetryActivation} disabled={busy} />
      </>
    );
  }
  if (!purchasesEnabled) return <Notice text={`${purchasesUnavailableMessage()}.`} />;
  if (offersLoading) {
    return (
      <ActivityIndicator
        color={colors.primary}
        accessibilityLabel={t('premium.loadingOffers')}
        style={{ marginVertical: space.md }}
      />
    );
  }
  if (packages.length === 0) return <Notice text={t('premium.noOffers')} />;
  return (
    <>
      {packages.map((pkg) => (
        <PassOption
          key={pkg.identifier}
          title={pkg.product.title}
          description={pkg.product.description || undefined}
          priceString={pkg.product.priceString}
          disabled={busy}
          onPress={() => onBuy(pkg)}
        />
      ))}
    </>
  );
}

export function PremiumPaywall(props: PaywallProps) {
  const { space } = useTheme();
  const { purchasesEnabled, busy, onRestore } = props;
  return (
    <>
      <Text variant="title1" accessibilityRole="header">
        {t('premium.title')}
      </Text>
      <Text variant="body" color="textSecondary" style={{ marginTop: space.xs, marginBottom: space.lg }}>
        {t('premium.body')}
      </Text>

      <PassOffers {...props} />

      <Text variant="callout" color="textSecondary" style={{ marginTop: space.sm }}>
        {t('premium.oneTime')}
      </Text>

      {purchasesEnabled && (
        <View style={[styles.centerRow, { marginTop: space.sm }]}>
          <Button label={t('premium.restore')} variant="quiet" size="sm" onPress={onRestore} disabled={busy} />
        </View>
      )}

      <BenefitsTable />
    </>
  );
}

const styles = StyleSheet.create({
  centerRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
});
