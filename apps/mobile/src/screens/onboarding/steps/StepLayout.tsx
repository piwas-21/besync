// design: tokens-only
/**
 * The frame every onboarding step shares: a quiet icon, one question, a hint, the step's own
 * content (scrollable, so large text and small screens still fit) and the actions at the bottom.
 */

import React from 'react';
import { ScrollView, StyleSheet, View, type TextStyle } from 'react-native';
import { Button, Icon, Text, useTheme, type IconName } from '../../../design';
import { t } from '../../../i18n';

interface LayoutProps {
  icon: IconName;
  title: string;
  hint: string;
  children?: React.ReactNode;
  actions: React.ReactNode;
}

export function StepLayout({ icon, title, hint, children, actions }: LayoutProps) {
  const { colors, space, radius } = useTheme();
  return (
    <View style={[styles.container, { paddingHorizontal: space.lg, paddingTop: space.xl, paddingBottom: space.lg }]}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={{ paddingBottom: space.lg }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.header, { marginBottom: space.xl }]}>
          <View
            style={[
              styles.iconCircle,
              { backgroundColor: colors.primarySoft, borderRadius: radius.full, padding: space.md, marginBottom: space.md },
            ]}
          >
            <Icon name={icon} size={28} color="onPrimarySoft" />
          </View>
          <Text variant="title1" accessibilityRole="header" style={styles.center}>
            {title}
          </Text>
          <Text variant="callout" color="textSecondary" style={[styles.center, { marginTop: space.xs }]}>
            {hint}
          </Text>
        </View>
        {children}
      </ScrollView>
      <View style={{ gap: space.xs }}>{actions}</View>
    </View>
  );
}

interface ActionsProps {
  /** The main action; a step whose main action lives in its content (the selfie) leaves it out. */
  onContinue?: () => void;
  continueLabel?: string;
  continueDisabled?: boolean;
  loading?: boolean;
  onBack?: () => void;
  backDisabled?: boolean;
  onSkip?: () => void;
  skipLabel?: string;
}

export function StepActions({
  onContinue,
  continueLabel,
  continueDisabled = false,
  loading = false,
  onBack,
  backDisabled = false,
  onSkip,
  skipLabel,
}: ActionsProps) {
  return (
    <>
      {onContinue ? (
        <Button
          label={continueLabel ?? t('onboarding.continue')}
          onPress={onContinue}
          disabled={continueDisabled}
          loading={loading}
        />
      ) : null}
      {onBack || onSkip ? (
        <View style={styles.row}>
          {onBack ? (
            <Button label={t('onboarding.back')} variant="quiet" size="sm" onPress={onBack} disabled={backDisabled} />
          ) : (
            <View />
          )}
          {onSkip ? (
            <Button label={skipLabel ?? t('onboarding.skip')} variant="quiet" size="sm" onPress={onSkip} />
          ) : null}
        </View>
      ) : null}
    </>
  );
}

/** Text field look for the steps (theme surface, readable size, red border on an error). */
export function useFieldStyle(hasError: boolean, align: TextStyle['textAlign'] = 'center'): TextStyle {
  const { colors, space, radius, type } = useTheme();
  return {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: hasError ? colors.danger : colors.border,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    color: colors.text,
    fontSize: type.headline.fontSize,
    minHeight: 52,
    textAlign: align,
  };
}

/** The error line under a field, announced when it appears. */
export function FieldError({ message }: { message: string }) {
  const { space } = useTheme();
  if (!message) return null;
  return (
    <Text
      variant="caption"
      color="danger"
      accessibilityLiveRegion="polite"
      style={[styles.center, { marginTop: space.xs }]}
    >
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'space-between' },
  flex: { flex: 1 },
  header: { alignItems: 'center' },
  iconCircle: { alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
