// design: tokens-only
/**
 * BeSync Welcome Screen: the brand-first entry point, "Don't just match. Be Sync."
 *
 * Calm by design: no urgency, no "X people are swiping", no social-proof tricks. A gentle fade-in
 * that does not move under Reduce Motion. Sign-in paths: email sign-up (register), Apple / Google (social
 * sign-in, unchanged), email. The legal line links to the Terms and the Privacy Policy.
 */

import React, { useEffect, useRef } from 'react';
import { Animated, StatusBar, StyleSheet, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthStackParamList } from '../../navigation/types';
import { SocialSignInSection } from '../../components/SocialSignInSection';
import { Button, Text, screenGutter, useTheme } from '../../design';
import { t } from '../../i18n';
import { LegalLine } from '../../features/auth/LegalLine';

type Props = NativeStackScreenProps<AuthStackParamList, 'Welcome'>;

const ENTER_OFFSET = 24;

export const WelcomeScreen: React.FC<Props> = ({ navigation }) => {
  const { colors, space, scheme, reduceMotion, motion } = useTheme();
  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const lift = useRef(new Animated.Value(reduceMotion ? 0 : ENTER_OFFSET)).current;

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(1);
      lift.setValue(0);
      return undefined;
    }
    const duration = motion.durations.slow * 2;
    const animation = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration, useNativeDriver: true }),
      Animated.timing(lift, { toValue: 0, duration, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, motion, opacity, lift]);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <Animated.View
        style={[
          styles.content,
          { paddingHorizontal: screenGutter, paddingTop: space.xl, paddingBottom: space.lg },
          { opacity, transform: [{ translateY: lift }] },
        ]}
      >
        {/* The brand fills the space above the actions and sits in its optical centre; the actions and
            the legal line stay at the bottom, within thumb reach, as in every leading dating app. */}
        <View style={styles.brand}>
          <Text variant="display" color="primary" accessibilityRole="header">
            BeSync
          </Text>
          <View style={[styles.tagline, { marginTop: space.sm, gap: space.xxs }]}>
            <Text variant="title2" color="textSecondary">
              {t('onboarding.welcome.taglineStart')}
            </Text>
            <Text variant="title2" color="primary">
              {t('onboarding.welcome.taglineEnd')}
            </Text>
          </View>
          <Text
            variant="body"
            color="textSecondary"
            style={[styles.centered, { marginTop: space.lg }]}
          >
            {t('onboarding.welcome.mission')}
          </Text>
        </View>

        <View style={{ gap: space.sm, paddingBottom: space.md }}>
          <Button
            label={t('onboarding.welcome.createAccount')}
            icon="userPlus"
            onPress={() => navigation.navigate('Register')}
          />

          {/* Apple (iOS, when available) and Google (when configured); renders nothing otherwise. */}
          <SocialSignInSection />

          <Button
            label={t('onboarding.welcome.email')}
            variant="secondary"
            onPress={() => navigation.navigate('Login')}
          />
        </View>

        <View>
          <LegalLine
            onTerms={() => navigation.navigate('Terms')}
            onPrivacy={() => navigation.navigate('Privacy')}
          />
        </View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1 },
  brand: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tagline: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  centered: { textAlign: 'center' },
});
