// design: tokens-only
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';
import { useTheme } from '../ThemeContext';
import type { ColorRole } from '../tokens/colors';
import { minTouchTarget, screenGutter } from '../tokens/layout';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export type ToastTone = 'neutral' | 'success' | 'error';

export interface ToastOptions {
  message: string;
  tone?: ToastTone;
  /** How long it stays; default 4000 ms. */
  durationMs?: number;
  /** A quiet button inside the toast (for example Undo); pressing it hides the toast, then runs onPress. */
  action?: { label: string; onPress: () => void };
}

export interface ToastApi {
  show(opts: ToastOptions): void;
}

const DEFAULT_DURATION_MS = 4000;

/** Without a provider (a test, a storybook) showing a toast does nothing instead of crashing. */
const NOOP_API: ToastApi = { show: () => undefined };
const ToastContext = createContext<ToastApi>(NOOP_API);

interface ActiveToast {
  id: number;
  message: string;
  tone: ToastTone;
  action?: NonNullable<ToastOptions['action']>;
}

const TONES: Record<ToastTone, { bg: ColorRole; fg: ColorRole; icon: IconName }> = {
  neutral: { bg: 'text', fg: 'bg', icon: 'info' },
  success: { bg: 'trustSoft', fg: 'onTrustSoft', icon: 'checkCircle' },
  error: { bg: 'danger', fg: 'onDanger', icon: 'warningCircle' },
};

/** Show a short, non-blocking message. One toast at a time: a new one replaces the one on screen. */
export function useToast(): ToastApi {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const [active, setActive] = useState<ActiveToast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const counter = useRef(0);

  const clearTimer = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const show = useCallback(
    ({ message, tone = 'neutral', durationMs, action }: ToastOptions) => {
      if (message.trim() === '') return;
      clearTimer();
      counter.current += 1;
      const id = counter.current;
      setActive({ id, message, tone, action });
      // iOS speaks a toast only when told to; Android announces the live region on its own (twice otherwise).
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(action ? `${message}. ${action.label}` : message);
      const duration = durationMs !== undefined && durationMs > 0 ? durationMs : DEFAULT_DURATION_MS;
      timer.current = setTimeout(() => {
        timer.current = null;
        setActive((current) => (current?.id === id ? null : current));
      }, duration);
    },
    [clearTimer],
  );

  useEffect(() => clearTimer, [clearTimer]);

  const runAction = useCallback(
    (action: NonNullable<ToastOptions['action']>) => {
      clearTimer();
      setActive(null);
      action.onPress();
    },
    [clearTimer],
  );

  const api = useMemo<ToastApi>(() => ({ show }), [show]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastHost toast={active} onAction={runAction} />
    </ToastContext.Provider>
  );
}

/**
 * Sits at the top (the tab bar and the keyboard stay free); touches pass through the empty area.
 * Needs a SafeAreaProvider above it (App.tsx mounts one).
 *
 * iOS: native-stack `presentation: 'modal'` screens (EditProfile, EditPrompts, Premium) and RN
 * Modals are separate view controllers that would cover an ordinary absolute view, so the host is
 * drawn in react-native-screens' FullWindowOverlay (a view on the window itself, above every modal).
 * Android and web draw it as a normal overlay: their modals do not cover the app view.
 */
function ToastHost({
  toast,
  onAction,
}: {
  toast: ActiveToast | null;
  onAction: (action: NonNullable<ToastOptions['action']>) => void;
}) {
  const { colors, radius, space, reduceMotion, motion } = useTheme();
  const insets = useSafeAreaInsets();
  if (toast === null) return null;
  const tone = TONES[toast.tone];
  const host = (
    <View
      testID="toast-host"
      pointerEvents={toast.action ? 'box-none' : 'none'}
      style={[styles.host, { top: insets.top + space.xs, paddingHorizontal: screenGutter }]}
    >
      <Animated.View
        key={toast.id}
        testID="toast"
        accessibilityLiveRegion="polite"
        entering={reduceMotion ? undefined : FadeInUp.duration(motion.durations.base)}
        style={[
          styles.toast,
          {
            backgroundColor: colors[tone.bg],
            borderRadius: radius.md,
            paddingHorizontal: space.md,
            paddingVertical: space.sm,
          },
        ]}
      >
        <Icon name={tone.icon} size={20} color={tone.fg} />
        <Text variant="callout" color={tone.fg} style={[styles.message, { marginLeft: space.xs }]}>
          {toast.message}
        </Text>
        {toast.action ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={toast.action.label}
            hitSlop={space.xxs}
            onPress={() => onAction(toast.action!)}
            style={[styles.action, { marginLeft: space.xs, paddingHorizontal: space.xs }]}
          >
            <Text variant="label" color={tone.fg} style={styles.actionLabel}>
              {toast.action.label}
            </Text>
          </PressableScale>
        ) : null}
      </Animated.View>
    </View>
  );
  return Platform.OS === 'ios' ? <FullWindowOverlay>{host}</FullWindowOverlay> : host;
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%' },
  message: { flexShrink: 1 },
  action: { minHeight: minTouchTarget, minWidth: minTouchTarget, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { textDecorationLine: 'underline' },
});
