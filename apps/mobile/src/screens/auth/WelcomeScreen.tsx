/**
 * BeSync Welcome Screen
 * Brand-first entry point — "Don't just match. Be Sync."
 * 
 * Quality Gate: Implements Welcome Screen pattern used by 5/5 competitors.
 * Enhancement: Anti-dopamine design (no urgency), privacy-first messaging,
 * mission-aligned microcopy. No "X people swiping" or social proof manipulation.
 */

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  Animated,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../navigation/types';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';

type Props = NativeStackScreenProps<AuthStackParamList, 'Welcome'>;

export const WelcomeScreen: React.FC<Props> = ({ navigation }) => {
  // Subtle fade-in animation (anti-dopamine: calm, deliberate)
  const fadeAnim = React.useRef(new Animated.Value(0)).current;
  const slideAnim = React.useRef(new Animated.Value(30)).current;

  React.useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 800,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.background} />
      
      <Animated.View 
        style={[
          styles.content,
          { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }
        ]}
      >
        {/* Brand Identity */}
        <View style={styles.brandSection}>
          <Text style={styles.logo}>BeSync</Text>
          <View style={styles.taglineContainer}>
            <Text style={styles.tagline}>Don't just match.</Text>
            <Text style={styles.taglineAccent}>Be Sync.</Text>
          </View>
          <Text style={styles.mission}>
            Find connections that matter.{'\n'}
            No ads. No games. Just genuine people.
          </Text>
        </View>

        {/* Auth Options */}
        <View style={styles.authSection}>
          {/* Primary: Continue with Phone (industry standard) */}
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => navigation.navigate('Register')}
            accessibilityLabel="Continue with Phone"
            accessibilityRole="button"
          >
            <Text style={styles.primaryButtonIcon}>📱</Text>
            <Text style={styles.primaryButtonText}>Continue with Phone</Text>
          </TouchableOpacity>

          {/* Social Login Options */}
          <TouchableOpacity
            style={styles.socialButton}
            onPress={() => {/* Google OAuth — R1.5/R1.7 */}}
            accessibilityLabel="Continue with Google"
            accessibilityRole="button"
          >
            <Text style={styles.socialButtonIcon}>G</Text>
            <Text style={styles.socialButtonText}>Continue with Google</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.socialButton}
            onPress={() => {/* Apple Sign-In — R1.6/R1.7 */}}
            accessibilityLabel="Continue with Apple"
            accessibilityRole="button"
          >
            <Text style={styles.socialButtonIcon}>🍎</Text>
            <Text style={styles.socialButtonText}>Continue with Apple</Text>
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Email fallback (demoted per competitive analysis) */}
          <TouchableOpacity
            style={styles.emailButton}
            onPress={() => navigation.navigate('Login')}
            accessibilityLabel="Sign in with email"
            accessibilityRole="button"
          >
            <Text style={styles.emailButtonText}>Sign in with email</Text>
          </TouchableOpacity>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>
            By continuing, you agree to our{' '}
            <Text style={styles.footerLink}>Terms of Service</Text>
            {' '}and{' '}
            <Text style={styles.footerLink}>Privacy Policy</Text>
          </Text>
        </View>
      </Animated.View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xxl,
    paddingBottom: SPACING.lg,
  },
  brandSection: {
    alignItems: 'center',
    marginTop: SPACING.xxl,
  },
  logo: {
    fontSize: 52,
    fontWeight: 'bold',
    color: COLORS.primary,
    letterSpacing: -1,
  },
  taglineContainer: {
    flexDirection: 'row',
    marginTop: SPACING.md,
    gap: 6,
  },
  tagline: {
    fontSize: FONT_SIZES.xl,
    color: COLORS.textSecondary,
    fontWeight: '300',
  },
  taglineAccent: {
    fontSize: FONT_SIZES.xl,
    color: COLORS.primary,
    fontWeight: '600',
  },
  mission: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: SPACING.lg,
    lineHeight: 24,
  },
  authSection: {
    gap: SPACING.md,
  },
  primaryButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    minHeight: 52,
  },
  primaryButtonIcon: {
    fontSize: 20,
  },
  primaryButtonText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZES.md,
    fontWeight: '600',
  },
  socialButton: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    minHeight: 52,
  },
  socialButtonIcon: {
    fontSize: 18,
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  socialButtonText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZES.md,
    fontWeight: '500',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: SPACING.xs,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
    marginHorizontal: SPACING.md,
  },
  emailButton: {
    paddingVertical: SPACING.sm,
    alignItems: 'center',
  },
  emailButtonText: {
    color: COLORS.primary,
    fontSize: FONT_SIZES.sm,
    fontWeight: '500',
  },
  footer: {
    paddingTop: SPACING.md,
  },
  footerText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.xs,
    textAlign: 'center',
    lineHeight: 18,
  },
  footerLink: {
    color: COLORS.primaryLight,
    textDecorationLine: 'underline',
  },
});

export default WelcomeScreen;
