// design: tokens-only
/**
 * Free | Premium, row by row. Each row reads as one sentence for screen readers, and an (i)
 * button opens a sheet that explains it. Trust and safety rows are free in both columns.
 */

import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Card, Icon, PressableScale, Sheet, Text, useTheme, minTouchTarget } from '../../design';
import { t } from '../../i18n';
import { BENEFITS, type Benefit, type BenefitValue } from './benefits';

const valueWords = (value: BenefitValue): string => {
  if (typeof value === 'number') return String(value);
  return t(value ? 'premium.benefits.included' : 'premium.benefits.notIncluded');
};

const rowLabel = (row: Benefit): string => {
  const label = t(row.labelKey);
  if (row.freeValue === true && row.premiumValue === true) {
    return t('premium.benefits.row.a11yAll', { label });
  }
  return t('premium.benefits.row.a11y', {
    label,
    free: valueWords(row.freeValue),
    premium: valueWords(row.premiumValue),
  });
};

const numberOr = (value: BenefitValue): number => (typeof value === 'number' ? value : 0);

function Cell({ value }: Readonly<{ value: BenefitValue }>) {
  if (typeof value === 'number') {
    return (
      <Text variant="headline" style={styles.cell}>
        {value}
      </Text>
    );
  }
  return (
    <View style={styles.cell}>
      <Icon name={value ? 'check' : 'minus'} size={20} color={value ? 'trust' : 'textSecondary'} />
    </View>
  );
}

export function BenefitsTable() {
  const { colors, space } = useTheme();
  // The last opened row stays in state so the sheet keeps its text during the close animation.
  const [open, setOpen] = useState<Benefit | null>(null);
  const [visible, setVisible] = useState(false);
  const show = (row: Benefit) => {
    setOpen(row);
    setVisible(true);
  };

  return (
    <Card style={{ marginTop: space.xl }} testID="benefits-table">
      <Text variant="headline" accessibilityRole="header">
        {t('premium.benefits.title')}
      </Text>
      <Text variant="callout" color="textSecondary" style={{ marginTop: space.xs }}>
        {t('premium.benefits.subtitle')}
      </Text>

      <View
        style={[styles.row, { marginTop: space.md, paddingBottom: space.xs }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={styles.label} />
        <Text variant="caption" color="textSecondary" style={styles.cell}>
          {t('premium.benefits.free')}
        </Text>
        <Text variant="caption" color="textSecondary" style={styles.cell}>
          {t('premium.benefits.premium')}
        </Text>
        <View style={styles.info} />
      </View>

      {BENEFITS.map((row) => (
        <View
          key={row.id}
          testID={`benefit-${row.id}`}
          style={[styles.row, { borderTopWidth: 1, borderTopColor: colors.border }]}
        >
          <View
            accessible
            accessibilityLabel={rowLabel(row)}
            style={[styles.row, styles.grow, { paddingVertical: space.sm }]}
          >
            <Text variant="callout" style={styles.label}>
              {t(row.labelKey)}
            </Text>
            <Cell value={row.freeValue} />
            <Cell value={row.premiumValue} />
          </View>
          <PressableScale
            testID={`benefit-info-${row.id}`}
            accessibilityRole="button"
            accessibilityLabel={t('premium.benefits.about', { label: t(row.labelKey) })}
            onPress={() => show(row)}
            style={styles.info}
          >
            <Icon name="info" size={20} color="textSecondary" />
          </PressableScale>
        </View>
      ))}

      <Sheet
        visible={visible}
        onClose={() => setVisible(false)}
        title={open ? t(open.labelKey) : ''}
        closeLabel={t('common.close')}
        testID="benefit-sheet"
      >
        {open && (
          <Text variant="body" color="textSecondary">
            {t(open.infoKey, { free: numberOr(open.freeValue), premium: numberOr(open.premiumValue) })}
          </Text>
        )}
      </Sheet>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
  label: { flex: 2 },
  cell: { flex: 1, alignItems: 'center', textAlign: 'center' },
  info: { width: minTouchTarget, height: minTouchTarget, alignItems: 'center', justifyContent: 'center' },
});
