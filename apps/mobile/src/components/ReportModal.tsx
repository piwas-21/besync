/**
 * Report/Block Modal
 *
 * R2.9: Safety-critical component for reporting and blocking users.
 * Accessible from profile cards, chat screens, and profile views.
 *
 * Trust & Safety requirements:
 * - Block immediately hides user from all surfaces
 * - Report captures reason + optional description
 * - Both actions are irreversible (safety priority)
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
import apiClient from '../api/client';

interface ReportModalProps {
  visible: boolean;
  onClose: () => void;
  targetUserId: string;
  targetUserName?: string;
}

type ReportReason =
  | 'FAKE_PROFILE'
  | 'HARASSMENT'
  | 'INAPPROPRIATE_CONTENT'
  | 'SPAM'
  | 'UNDERAGE'
  | 'SCAM'
  | 'OTHER';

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
  targetUserId,
  targetUserName = 'this user',
}) => {
  const [mode, setMode] = useState<'choose' | 'report'>('choose');
  const [selectedReason, setSelectedReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const resetState = () => {
    setMode('choose');
    setSelectedReason(null);
    setDescription('');
    setSubmitting(false);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleBlock = async () => {
    Alert.alert(
      'Block User',
      `Block ${targetUserName}? They won't be able to see your profile or contact you. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiClient.post('/blocks', {
                blockedUserId: targetUserId,
              });
              Alert.alert('Blocked', `${targetUserName} has been blocked.`);
              handleClose();
            } catch {
              Alert.alert('Error', 'Failed to block user. Please try again.');
            }
          },
        },
      ],
    );
  };

  const handleReport = async () => {
    if (!selectedReason) {
      Alert.alert('Select a reason', 'Please select why you are reporting this user.');
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post('/reports', {
        reportedId: targetUserId,
        reason: selectedReason,
        description: description.trim() || undefined,
      });

      Alert.alert(
        'Report Submitted',
        'Thank you for keeping BeSync safe. Our team will review this report within 24 hours.',
        [
          {
            text: 'Also Block',
            style: 'destructive',
            onPress: handleBlock,
          },
          {
            text: 'Done',
            onPress: handleClose,
          },
        ],
      );
    } catch {
      Alert.alert('Error', 'Failed to submit report. Please try again.');
    } finally {
      setSubmitting(false);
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
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={handleClose}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {mode === 'choose' ? 'Safety' : 'Report User'}
          </Text>
          <View style={{ width: 60 }} />
        </View>

        <ScrollView style={styles.content}>
          {mode === 'choose' ? (
            <>
              <Text style={styles.description}>
                Your safety matters. Choose an action below.
              </Text>

              {/* Block option */}
              <TouchableOpacity style={styles.actionCard} onPress={handleBlock}>
                <Text style={styles.actionIcon}>🚫</Text>
                <View style={styles.actionInfo}>
                  <Text style={styles.actionTitle}>Block {targetUserName}</Text>
                  <Text style={styles.actionDescription}>
                    They can't see your profile or message you
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Report option */}
              <TouchableOpacity
                style={styles.actionCard}
                onPress={() => setMode('report')}
              >
                <Text style={styles.actionIcon}>🚨</Text>
                <View style={styles.actionInfo}>
                  <Text style={styles.actionTitle}>Report {targetUserName}</Text>
                  <Text style={styles.actionDescription}>
                    Our safety team will review within 24 hours
                  </Text>
                </View>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.description}>
                Why are you reporting {targetUserName}?
              </Text>

              {/* Reason selection */}
              {REPORT_REASONS.map((reason) => (
                <TouchableOpacity
                  key={reason.value}
                  style={[
                    styles.reasonRow,
                    selectedReason === reason.value && styles.reasonRowSelected,
                  ]}
                  onPress={() => setSelectedReason(reason.value)}
                >
                  <Text style={styles.reasonIcon}>{reason.icon}</Text>
                  <Text style={styles.reasonLabel}>{reason.label}</Text>
                  {selectedReason === reason.value && (
                    <Text style={styles.checkmark}>✓</Text>
                  )}
                </TouchableOpacity>
              ))}

              {/* Optional description */}
              <Text style={styles.optionalLabel}>Additional details (optional)</Text>
              <TextInput
                style={styles.descriptionInput}
                placeholder="Tell us more..."
                placeholderTextColor={COLORS.textMuted}
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={3}
                maxLength={500}
              />

              {/* Submit */}
              <TouchableOpacity
                style={[styles.submitButton, submitting && styles.submitDisabled]}
                onPress={handleReport}
                disabled={submitting}
              >
                <Text style={styles.submitText}>
                  {submitting ? 'Submitting...' : 'Submit Report'}
                </Text>
              </TouchableOpacity>
            </>
          )}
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
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.lg,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  actionIcon: {
    fontSize: 28,
    marginRight: SPACING.md,
  },
  actionInfo: {
    flex: 1,
  },
  actionTitle: {
    fontSize: FONT_SIZES.md,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  actionDescription: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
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
