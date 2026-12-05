// design: tokens-only
/**
 * The frame every onboarding step shares: a literal icon, one question in Fraunces, a line of help,
 * the step's own content (scrollable, so large text and small screens still fit) and, pinned to the
 * bottom above the safe area and the keyboard, one primary button with an optional quiet link.
 */

import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type TextStyle } from 'react-native';
import { Button, Icon, Text, screenGutter, useTheme, type IconName } from '../../../design';
import { t } from '../../../i18n';

interface LayoutProps {
  icon: IconName;
  title: string;
  hint: string;
  children?: React.ReactNode;
  actions: React.ReactNode;
}

export function StepLayout({ icon, title, hint, children, actions }: Readonly<LayoutProps>) {
  const { colors, space, radius } = useTheme();
  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={{ paddingHorizontal: screenGutter, paddingTop: space.lg, paddingBottom: space.lg }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ marginBottom: space.xl, gap: space.xs }}>
          <View
            style={[
              styles.iconCircle,
              { backgroundColor: colors.primarySoft, borderRadius: radius.full, marginBottom: space.xs },
            ]}
          >
            <Icon name={icon} size={24} color="onPrimarySoft" />
          </View>
          <Text variant="title1" accessibilityRole="header">
            {title}
          </Text>
          <Text variant="callout" color="textSecondary">
            {hint}
          </Text>
        </View>
        {children}
      </ScrollView>
      <View
        style={{
          paddingHorizontal: screenGutter,
          paddingTop: space.sm,
          paddingBottom: space.sm,
          gap: space.xs,
          backgroundColor: colors.bg,
        }}
      >
        {actions}
      </View>
    </KeyboardAvoidingView>
  );
}

interface ActionsProps {
  /** The main action; a step whose main action lives in its content (the selfie) leaves it out. */
  onContinue?: () => void;
  continueLabel?: string;
  continueDisabled?: boolean;
  loading?: boolean;
  /** A quiet link under the main button, on steps that can be left for later. */
  onSkip?: () => void;
  skipLabel?: string;
}

export function StepActions({
  onContinue,
  continueLabel,
  continueDisabled = false,
  loading = false,
  onSkip,
  skipLabel,
}: Readonly<ActionsProps>) {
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
      {onSkip && skipLabel ? <Button label={skipLabel} variant="quiet" size="sm" onPress={onSkip} /> : null}
    </>
  );
}

/** Text field look for the steps (theme surface, readable size, red border on an error). */
export function useFieldStyle(hasError: boolean, align: TextStyle['textAlign'] = 'left'): TextStyle {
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
export function FieldError({ message }: Readonly<{ message: string }>) {
  const { space } = useTheme();
  if (!message) return null;
  return (
    <Text variant="caption" color="danger" accessibilityLiveRegion="polite" style={{ marginTop: space.xs }}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  iconCircle: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
