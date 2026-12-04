import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StatusBar, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, PressableScale, minTouchTarget, screenGutter, useTheme } from '../../design';
import { t } from '../../i18n';

interface Props {
  children: React.ReactNode;
  /** Shows a back arrow (top left) that calls this. Leave out when the screen has its own way back. */
  onBack?: () => void;
  /** Centres the content vertically when it is shorter than the screen. */
  centered?: boolean;
  /** Pinned under the scrolling form, above the safe area and the keyboard: the screen's one primary button. */
  footer?: React.ReactNode;
}

/** Shared frame of the auth screens: safe area, keyboard avoidance, scrolling form, optional back button. */
export function AuthScaffold({ children, onBack, centered = false, footer }: Readonly<Props>) {
  const { colors, space, scheme } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      {onBack ? (
        <View style={{ paddingHorizontal: space.xs, paddingTop: space.xxs }}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('auth.back')}
            onPress={onBack}
            hitSlop={space.xxs}
            style={{ width: minTouchTarget, height: minTouchTarget, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="back" size={24} color="text" />
          </PressableScale>
        </View>
      ) : null}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: centered ? 'center' : 'flex-start',
          paddingHorizontal: space.lg,
          paddingTop: onBack ? space.md : space.x4,
          paddingBottom: space.xl,
        }}
      >
        {children}
      </ScrollView>
      {footer ? (
        <View
          style={{
            paddingHorizontal: screenGutter,
            paddingTop: space.sm,
            paddingBottom: space.sm,
            backgroundColor: colors.bg,
          }}
        >
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
