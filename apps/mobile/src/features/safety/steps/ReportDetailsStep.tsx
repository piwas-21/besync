// design: tokens-only
import React from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, useTheme } from '../../../design';
import { minTouchTarget } from '../../../design/tokens/layout';
import { t } from '../../../i18n';
import { REPORT_DESCRIPTION_MAX, type ReportReason } from '../../../api/safety';
import { MultilineField } from '../../account/MultilineField';
import { REPORT_REASONS } from '../reportReasons';

interface Props {
  reason: ReportReason;
  note: string;
  onNoteChange: (note: string) => void;
  /** Tap on the chosen reason: back to the reason step. */
  onChangeReason: () => void;
  /** The message of a failed send, shown here so the person can try again. */
  error: string | null;
}

/** The chosen reason (tap to change), an optional note and, when a send failed, why. */
export function ReportDetailsStep({ reason, note, onNoteChange, onChangeReason, error }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  const option = REPORT_REASONS.find((r) => r.value === reason);
  const label = option ? t(option.label) : reason;
  return (
    <View testID="safety-details" style={{ gap: space.md }}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={t('safety.details.reason', { reason: label })}
        accessibilityHint={t('safety.details.changeHint')}
        testID="safety-change-reason"
        onPress={onChangeReason}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.sm,
          minHeight: minTouchTarget + space.xs,
          paddingVertical: space.xs,
          paddingHorizontal: space.md,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.primarySoft,
        }}
      >
        <Icon name={option?.icon ?? 'flag'} size={20} color="onPrimarySoft" />
        <Text style={{ flex: 1 }} color="onPrimarySoft">
          {label}
        </Text>
        <Icon name="edit" size={20} color="onPrimarySoft" />
      </PressableScale>
      <MultilineField
        label={t('safety.details.noteLabel')}
        accessibilityLabel={t('safety.details.noteA11y')}
        placeholder={t('safety.details.notePlaceholder')}
        value={note}
        onChangeText={onNoteChange}
        maxLength={REPORT_DESCRIPTION_MAX}
      />
      {error ? (
        <Text variant="callout" color="danger" accessibilityRole="alert" testID="safety-error">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
