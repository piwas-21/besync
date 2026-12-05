import React, { useContext, useEffect, useRef } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as SafeArea from 'react-native-safe-area-context';
import { useTheme } from '../ThemeContext';
import { minTouchTarget } from '../tokens/layout';
import { GlassSurface } from './GlassSurface';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

interface Props {
  visible: boolean;
  onClose: () => void;
  title: string;
  children?: React.ReactNode;
  /** Label of the close button (screen readers). */
  closeLabel?: string;
  testID?: string;
  /**
   * Runs once the Modal is gone (iOS `onDismiss`; Android has no such event, so it runs right away
   * when the sheet closes). Use it to start something that needs the screen free, such as the
   * image picker.
   */
  onDismiss?: () => void;
  /** Sits in the header between the title and the close button (for example Reset). */
  headerAction?: React.ReactNode;
  /** Stays below the scrolling content, above the bottom safe area (the primary action). */
  footer?: React.ReactNode;
}

/** Used when the safe-area module gives no context (partial test mocks): no inset, no crash. */
const NO_INSETS = React.createContext<{ bottom: number } | null>(null);
const InsetsContext = SafeArea.SafeAreaInsetsContext ?? NO_INSETS;

const MAX_HEIGHT_RATIO = '88%';
const HANDLE_WIDTH = 36;
const HANDLE_HEIGHT = 5;

/**
 * Bottom sheet: an RN Modal with a glass (chrome) panel, a 36 x 5 handle, a title and a labelled
 * close button.
 * Slides in unless Reduce Motion is on. Tapping the dimmed area closes it too (that tap is
 * not a second control for screen readers: the Close button is the one they get).
 */
export function Sheet({ visible, onClose, title, children, closeLabel = 'Close', testID, onDismiss, headerAction, footer }: Readonly<Props>) {
  const { colors, radius, space, reduceMotion } = useTheme();
  // Android draws edge to edge: keep the last control (Save) above the navigation bar.
  // Read the context directly: no provider (tests, previews) means no inset, not a crash.
  const bottomInset = useContext(InsetsContext)?.bottom ?? 0;
  const wasVisible = useRef(visible);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  useEffect(() => {
    // Only iOS reports the Modal as gone; elsewhere closing is the moment to run it.
    if (Platform.OS !== 'ios' && wasVisible.current && !visible) onDismissRef.current?.();
    wasVisible.current = visible;
  }, [visible]);
  return (
    <Modal
      visible={visible}
      onDismiss={Platform.OS === 'ios' ? onDismiss : undefined}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={reduceMotion ? 'none' : 'slide'}
      onRequestClose={onClose}
    >
      {/* 'padding' on both platforms: a Modal is its own window, so on Android edge to edge the system
          does not resize it for the keyboard. KeyboardAvoidingView pads the bottom by the overlap of
          its own frame and the keyboard, and the sheet's maxHeight shrinks with it. Where the system
          does resize, the frame shrinks first and the overlap is zero, so nothing moves twice. */}
      <KeyboardAvoidingView
        behavior="padding"
        style={[styles.root, { backgroundColor: colors.overlay }]}
      >
        {/* a11y-ignore: the dimmed backdrop only repeats what the Close button does */}
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <GlassSurface
          testID={testID}
          style={{
            maxHeight: MAX_HEIGHT_RATIO,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            overflow: 'hidden',
            paddingTop: space.sm,
          }}
        >
          <View
            testID="sheet-handle"
            style={[
              styles.handle,
              { backgroundColor: colors.borderStrong, borderRadius: radius.full, marginBottom: space.xs },
            ]}
          />
          <View style={[styles.header, { paddingHorizontal: space.lg }]}>
            <Text variant="title2" accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            {headerAction}
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={closeLabel}
              onPress={onClose}
              hitSlop={space.xs}
              style={styles.close}
            >
              <Icon name="close" size={24} />
            </PressableScale>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: space.lg,
              paddingTop: space.sm,
              paddingBottom: footer ? space.md : space.xl + bottomInset,
            }}
          >
            {children}
          </ScrollView>
          {footer ? (
            <View
              testID="sheet-footer"
              style={{
                paddingHorizontal: space.lg,
                paddingTop: space.sm,
                paddingBottom: space.md + bottomInset,
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.border,
              }}
            >
              {footer}
            </View>
          ) : null}
        </GlassSurface>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  handle: { alignSelf: 'center', width: HANDLE_WIDTH, height: HANDLE_HEIGHT },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flex: 1 },
  close: {
    minWidth: minTouchTarget,
    minHeight: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
