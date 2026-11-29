/** Styles of EditPromptsScreen, moved out to keep the screen small (its full restyle is deferred to T-077). */
import { StyleSheet } from 'react-native';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';

export const editPromptsStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: SPACING.lg,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: COLORS.textSecondary,
    marginTop: SPACING.md,
    fontSize: FONT_SIZES.md,
  },

  // Header
  headerSection: {
    marginBottom: SPACING.xl,
    marginTop: SPACING.md,
  },
  title: {
    fontSize: FONT_SIZES.xxl,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  subtitle: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
  },

  // Filled slot
  filledSlot: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  filledSlotContent: {
    flex: 1,
    marginRight: SPACING.md,
  },
  filledQuestion: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    marginBottom: SPACING.xs,
    fontWeight: '500',
  },
  filledAnswer: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textPrimary,
    lineHeight: 22,
  },
  slotActions: {
    flexDirection: 'column',
    gap: SPACING.xs,
  },
  editButton: {
    padding: SPACING.xs,
  },
  editButtonText: {
    fontSize: 18,
  },
  removeButton: {
    padding: SPACING.xs,
  },
  removeButtonText: {
    fontSize: 16,
    color: COLORS.error,
    fontWeight: '600',
  },

  // Empty slot
  emptySlot: {
    borderWidth: 2,
    borderColor: COLORS.border,
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: SPACING.xl,
    marginBottom: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptySlotIcon: {
    fontSize: 28,
    color: COLORS.primary,
    marginBottom: SPACING.xs,
  },
  emptySlotText: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
  },

  // Prompt picker
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.lg,
    marginTop: SPACING.sm,
  },
  pickerTitle: {
    fontSize: FONT_SIZES.lg,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  pickerSubtitle: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
    marginBottom: SPACING.xl,
    textAlign: 'center',
  },
  pickerSpacer: {
    width: 60,
  },
  cancelText: {
    fontSize: FONT_SIZES.md,
    color: COLORS.primary,
    fontWeight: '500',
  },
  saveText: {
    fontSize: FONT_SIZES.md,
    color: COLORS.primary,
    fontWeight: '700',
  },
  saveDisabled: {
    opacity: 0.4,
  },
  bottomSpacer: {
    height: SPACING.xxl,
  },

  // Category sections in picker
  categorySection: {
    marginBottom: SPACING.xl,
  },
  categoryHeader: {
    fontSize: FONT_SIZES.lg,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  promptOption: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    padding: SPACING.lg,
    marginBottom: SPACING.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  promptOptionText: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textPrimary,
    flex: 1,
    marginRight: SPACING.md,
  },
  promptOptionArrow: {
    fontSize: 22,
    color: COLORS.primary,
    fontWeight: '700',
  },

  // Answer editor
  editorContainer: {
    flex: 1,
  },
  editorPrompt: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
  },
  editorPromptText: {
    fontSize: FONT_SIZES.lg,
    color: COLORS.textPrimary,
    fontWeight: '500',
    lineHeight: 26,
  },
  textInput: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.lg,
    fontSize: FONT_SIZES.md,
    color: COLORS.textPrimary,
    minHeight: 120,
    textAlignVertical: 'top',
    lineHeight: 22,
  },
  charCount: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
    textAlign: 'right',
    marginTop: SPACING.sm,
  },
});
