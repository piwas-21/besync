/**
 * Report Modal
 *
 * R2.9: Safety-critical component for reporting users.
 * Captures a reason + optional description and sends the report through
 * safetyApi. The backend also blocks the reported user.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { COLORS, SPACING, FONT_SIZES } from '../constants';
import { track } from '../services/analytics';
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

const REPORT_REASONS: { value: ReportReason; label: string; icon: string }[] = [
  { value: 'FAKE_PROFILE', label: 'Fake Profile', icon: '🎭' },
  { value: 'HARASSMENT', label: 'Harassment', icon: '⚠️' },
  { value: 'INAPPROPRIATE_CONTENT', label: 'Inappropriate Content', icon: '🚫' },
  { value: 'SPAM', label: 'Spam', icon: '📧' },
  { value: 'UNDERAGE', label: 'Appears Underage', icon: '🔞' },
  { value: 'SCAM', label: 'Scam / Catfish', icon: '🎣' },
  { value: 'OTHER', label: 'Other', icon: '📝' },
];

export const ReportModal: React.FC<ReportModalProps> = ({
  visible,
  onClose,
  onReported,
  targetUserId,
  targetUserName = 'this user',
  conversationId,
}) => {
  const [selectedReason, setSelectedReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
      Alert.alert('Select a reason', 'Please select why you are reporting this user.');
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
      Alert.alert(
        'Report Submitted',
        `Thank you for keeping BeSync safe. ${targetUserName} has also been blocked.`,
      );
      onReported();
    } catch (err) {
      setSubmitting(false);
      Alert.alert(
        'Could not submit report',
        getSafetyErrorMessage(err, 'Failed to submit report. Please try again.'),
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
        style={styles.modalContainer}
      >
        <View style={styles.header}>
          <TouchableOpacity accessibilityRole="button" onPress={handleClose} disabled={submitting}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Report User</Text>
          <View style={{ width: 60 }} />
        </View>

        <ScrollView style={styles.content}>
          <Text style={styles.description}>
            Why are you reporting {targetUserName}? They will also be blocked.
          </Text>

          {REPORT_REASONS.map((reason) => (
            <TouchableOpacity
              accessibilityRole="radio"
              accessibilityLabel={reason.label}
              accessibilityState={{ checked: selectedReason === reason.value }}
              key={reason.value}
              style={[
                styles.reasonRow,
                selectedReason === reason.value && styles.reasonRowSelected,
              ]}
              onPress={() => setSelectedReason(reason.value)}
            >
              <Text style={styles.reasonIcon}>{reason.icon}</Text>
              <Text style={styles.reasonLabel}>{reason.label}</Text>
              {selectedReason === reason.value && <Text style={styles.checkmark}>✓</Text>}
            </TouchableOpacity>
          ))}

          <Text style={styles.optionalLabel}>Additional details (optional)</Text>
          <TextInput
            accessibilityLabel="Additional details"
            style={styles.descriptionInput}
            placeholder="Tell us more..."
            placeholderTextColor={COLORS.textMuted}
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={3}
            maxLength={REPORT_DESCRIPTION_MAX}
          />

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ disabled: submitting }}
            style={[styles.submitButton, submitting && styles.submitDisabled]}
            onPress={handleReport}
            disabled={submitting}
          >
            <Text style={styles.submitText}>
              {submitting ? 'Submitting...' : 'Submit Report'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  cancelText: {
    color: COLORS.primary,
    fontSize: FONT_SIZES.md,
  },
  headerTitle: {
    fontSize: FONT_SIZES.lg,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  content: {
    flex: 1,
    padding: SPACING.lg,
  },
  description: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
    marginBottom: SPACING.lg,
    lineHeight: 22,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    marginBottom: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  reasonRowSelected: {
    borderColor: COLORS.primary,
    backgroundColor: 'rgba(99, 102, 241, 0.08)',
  },
  reasonIcon: {
    fontSize: 20,
    marginRight: SPACING.sm,
    width: 28,
    textAlign: 'center',
  },
  reasonLabel: {
    flex: 1,
    fontSize: FONT_SIZES.md,
    color: COLORS.textPrimary,
  },
  checkmark: {
    color: COLORS.primary,
    fontSize: 18,
    fontWeight: '700',
  },
  optionalLabel: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
    marginTop: SPACING.lg,
    marginBottom: SPACING.xs,
  },
  descriptionInput: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZES.md,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  submitButton: {
    backgroundColor: '#FF5252',
    borderRadius: 14,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    marginTop: SPACING.lg,
    marginBottom: SPACING.xl,
  },
  submitDisabled: {
    opacity: 0.6,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: FONT_SIZES.md,
    fontWeight: '600',
  },
});

export default ReportModal;
