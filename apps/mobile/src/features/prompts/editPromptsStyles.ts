// design: tokens-only
/** Layout styles of EditPromptsScreen: built from the active theme (colours, spacing, radii, type). */
import { StyleSheet } from 'react-native';
import { resolveFontFamily, type Theme } from '../../design';

const MIN_TOUCH = 44;

export const makeEditPromptsStyles = ({ colors, space, radius, type, fontsReady }: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
      padding: space.lg,
    },
    centered: {
      flex: 1,
      backgroundColor: colors.bg,
      justifyContent: 'center',
      alignItems: 'center',
    },
    loadingText: { marginTop: space.md },

    // Header
    headerSection: { marginBottom: space.xl, marginTop: space.md },
    headerTitle: { marginBottom: space.xxs },

    // Filled slot
    filledSlot: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.md,
      padding: space.lg,
      marginBottom: space.md,
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    filledSlotContent: { flex: 1, marginRight: space.md },
    filledQuestion: { marginBottom: space.xxs },
    slotActions: { flexDirection: 'column' },
    slotAction: {
      minWidth: MIN_TOUCH,
      minHeight: MIN_TOUCH,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // Empty slot
    emptySlot: {
      borderWidth: 2,
      borderColor: colors.borderStrong,
      borderStyle: 'dashed',
      borderRadius: radius.md,
      padding: space.xl,
      marginBottom: space.md,
      minHeight: MIN_TOUCH,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // Header row of the picker and the editor
    pickerHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: space.lg,
      marginTop: space.xs,
    },
    headerAction: { minHeight: MIN_TOUCH, minWidth: 72, justifyContent: 'center' },
    headerActionEnd: { alignItems: 'flex-end' },
    saveDisabled: { opacity: 0.4 },
    pickerSubtitle: { marginBottom: space.xl, textAlign: 'center' },
    bottomSpacer: { height: space.xxl },

    // Category sections in picker
    categorySection: { marginBottom: space.xl },
    categoryHeader: { marginBottom: space.md },
    promptOption: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.md,
      padding: space.lg,
      marginBottom: space.xs,
      minHeight: MIN_TOUCH,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    promptOptionText: { flex: 1, marginRight: space.md },

    // Answer editor
    editorContainer: { flex: 1 },
    editorPrompt: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.md,
      padding: space.lg,
      marginBottom: space.lg,
    },
    textInput: {
      backgroundColor: colors.surface,
      borderColor: colors.borderStrong,
      borderWidth: 1,
      borderRadius: radius.md,
      padding: space.lg,
      color: colors.text,
      fontFamily: resolveFontFamily(type.body.family, type.body.fontWeight, fontsReady),
      fontSize: type.body.fontSize,
      minHeight: 120,
      textAlignVertical: 'top',
    },
    charCount: { textAlign: 'right', marginTop: space.xs },
  });

export type EditPromptsStyles = ReturnType<typeof makeEditPromptsStyles>;
