// design: tokens-only
/**
 * Report Modal
 *
 * R2.9: Safety-critical component for reporting users.
 * Captures a reason + optional description and sends the report through
 * safetyApi. The backend also blocks the reported user.
 */

import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, View } from 'react-native';
import { Button, Icon, PressableScale, Text, useTheme, type IconName } from '../design';
import { t, type TranslationKey } from '../i18n';
import { track } from '../services/analytics';
import { MultilineField } from '../features/account/MultilineField';
import {
  safetyApi,
  getSafetyErrorMessage,
  ReportReason,
  REPORT_DESCRIPTION_MAX,
} from '../api/safety';

interface ReportModalProps {
  visible: boolean;
  onClose: () => void;
  /** Called after the report was accepted (the user is now also blocked). */
  onReported: () => void;
  targetUserId: string;
  targetUserName?: string;
  conversationId?: string;
}

const REPORT_REASONS: { value: ReportReason; label: TranslationKey; icon: IconName }[] = [
  { value: 'FAKE_PROFILE', label: 'report.reason.FAKE_PROFILE', icon: 'user-x' },
  { value: 'HARASSMENT', label: 'report.reason.HARASSMENT', icon: 'alert-triangle' },
  { value: 'INAPPROPRIATE_CONTENT', label: 'report.reason.INAPPROPRIATE_CONTENT', icon: 'eye-off' },
  { value: 'SPAM', label: 'report.reason.SPAM', icon: 'mail' },
  { value: 'UNDERAGE', label: 'report.reason.UNDERAGE', icon: 'alert-octagon' },
  { value: 'SCAM', label: 'report.reason.SCAM', icon: 'shield-off' },
  { value: 'OTHER', label: 'report.reason.OTHER', icon: 'edit-3' },
];

/**
 * Cancel sizes to its content (measured); a spacer of the same width balances the right side, so the
 * title stays centred in flow, the header grows with a wrapped title, and nothing overlaps whatever the
 * label length or text size. Cancel keeps a 44pt target.
 */
const HEADER_MIN = 44;
/** Smallest title width worth keeping beside Cancel; below it the header stacks Cancel above the title. */
const TITLE_MIN = 120;
/** Header text scales to 1.5x at most, like native nav bars (a fixed-height row); body text stays uncapped. */
const HEADER_FONT_CAP = 1.5;

export const ReportModal: React.FC<ReportModalProps> = ({
  visible,
  onClose,
  onReported,
  targetUserId,
  targetUserName,
  conversationId,
}) => {
  const { colors, space, radius } = useTheme();
  const name = targetUserName ?? t('report.thisUser');
  const [selectedReason, setSelectedReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cancelWidth, setCancelWidth] = useState(0);
  const [rowWidth, setRowWidth] = useState<number | null>(null);
  const side = Math.max(HEADER_MIN, cancelWidth);
  const stacked = rowWidth !== null && rowWidth - 2 * side < TITLE_MIN;

  const resetState = () => {
    setSelectedReason(null);
    setDescription('');
    setSubmitting(false);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleReport = async () => {
    if (!selectedReason) {
      Alert.alert(t('report.noReasonTitle'), t('report.noReasonBody'));
      return;
    }

    setSubmitting(true);
    try {
      await safetyApi.reportUser({
        reportedUserId: targetUserId,
        reason: selectedReason,
        description: description.trim() || undefined,
        conversationId,
      });
      track('report_submitted');
      resetState();
      Alert.alert(t('report.doneTitle'), t(conversationId ? 'report.doneBodyChat' : 'report.doneBody', { name }));
      onReported();
    } catch (err) {
      setSubmitting(false);
      Alert.alert(
        t('report.failedTitle'),
        getSafetyErrorMessage(err, t('report.failedFallback')),
      );
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1, backgroundColor: colors.bg }}
      >
        <View
          testID="report-header"
          onLayout={(e) => setRowWidth(e.nativeEvent.layout.width - 2 * space.md)}
          style={{
            flexDirection: stacked ? 'column' : 'row',
            alignItems: stacked ? 'stretch' : 'center',
            paddingHorizontal: space.md,
            paddingTop: space.md,
            paddingBottom: space.xs,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
          }}
        >
          <View
            testID="report-cancel-slot"
            onLayout={(e) => setCancelWidth(e.nativeEvent.layout.width)}
            style={{ alignSelf: 'flex-start', minWidth: HEADER_MIN, minHeight: HEADER_MIN, justifyContent: 'center', alignItems: 'flex-start' }}
          >
            <Button
              variant="quiet"
              size="sm"
              label={t('report.cancel')}
              onPress={handleClose}
              disabled={submitting}
              maxFontSizeMultiplier={HEADER_FONT_CAP}
              style={{ paddingHorizontal: space.xs, minHeight: HEADER_MIN }}
            />
          </View>
          <Text
            variant="headline"
            accessibilityRole="header"
            numberOfLines={2}
            maxFontSizeMultiplier={HEADER_FONT_CAP}
            testID="report-title"
            style={stacked ? { textAlign: 'center', paddingHorizontal: space.xs } : { flex: 1, textAlign: 'center', paddingHorizontal: space.xs }}
          >
            {t('report.title')}
          </Text>
          {stacked ? null : <View testID="report-spacer-slot" style={{ width: side }} />}
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: space.lg, gap: space.xs }}
        >
          <Text color="textSecondary" style={{ marginBottom: space.sm }}>
            {t(conversationId ? 'report.introChat' : 'report.intro', { name })}
          </Text>

          {REPORT_REASONS.map((reason) => {
            const selected = selectedReason === reason.value;
            const label = t(reason.label);
            return (
              <PressableScale
                key={reason.value}
                accessibilityRole="radio"
                accessibilityLabel={label}
                accessibilityState={{ checked: selected }}
                onPress={() => setSelectedReason(reason.value)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  minHeight: 52,
                  gap: space.sm,
                  paddingHorizontal: space.md,
                  borderRadius: radius.md,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? colors.primary : colors.border,
                  backgroundColor: selected ? colors.primarySoft : colors.surface,
                }}
              >
                <Icon name={reason.icon} size={20} color={selected ? 'onPrimarySoft' : 'textSecondary'} />
                <Text style={{ flex: 1 }} color={selected ? 'onPrimarySoft' : 'text'}>
                  {label}
                </Text>
                {selected ? <Icon name="check" size={20} color="onPrimarySoft" /> : null}
              </PressableScale>
            );
          })}

          <View style={{ marginTop: space.md }}>
            <MultilineField
              label={t('report.detailsOptional')}
              accessibilityLabel={t('report.detailsLabel')}
              placeholder={t('report.detailsPlaceholder')}
              value={description}
              onChangeText={setDescription}
              maxLength={REPORT_DESCRIPTION_MAX}
            />
          </View>

          <Button
            variant="danger"
            label={submitting ? t('report.submitting') : t('report.submit')}
            onPress={() => void handleReport()}
            disabled={submitting}
            loading={submitting}
            style={{ marginTop: space.md, marginBottom: space.xl }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
};
