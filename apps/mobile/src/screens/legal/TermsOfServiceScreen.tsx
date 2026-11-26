/**
 * BeSync Terms of Service Screen
 *
 * R3.2: Terms of Service accessible from Settings and Registration.
 */

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';

interface TermsScreenProps {
  navigation?: any;
}

export const TermsOfServiceScreen: React.FC<TermsScreenProps> = ({ navigation }) => {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} onPress={() => navigation?.goBack()}>
          <Text style={styles.backButton}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Terms of Service</Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.lastUpdated}>Last updated: February 7, 2026</Text>

        <Text style={styles.sectionTitle}>1. Acceptance of Terms</Text>
        <Text style={styles.paragraph}>
          By creating an account or using BeSync, you agree to these Terms of Service ("Terms"). If you do not agree, do not use BeSync.
        </Text>

        <Text style={styles.sectionTitle}>2. Eligibility</Text>
        <Text style={styles.paragraph}>
          You must be at least 18 years old to use BeSync. By using the app, you confirm that you are 18 or older and legally able to enter into this agreement.
        </Text>

        <Text style={styles.sectionTitle}>3. Account Responsibilities</Text>
        <Text style={styles.paragraph}>
          You are responsible for maintaining the confidentiality of your login credentials. You agree to:
        </Text>
        <Text style={styles.bulletItem}>• Provide accurate and truthful information</Text>
        <Text style={styles.bulletItem}>• Use only one account per person</Text>
        <Text style={styles.bulletItem}>• Not share your account with others</Text>
        <Text style={styles.bulletItem}>• Notify us immediately of unauthorized access</Text>

        <Text style={styles.sectionTitle}>4. Community Guidelines</Text>
        <Text style={styles.paragraph}>
          BeSync is built on respect. You agree not to:
        </Text>
        <Text style={styles.bulletItem}>• Harass, bully, or intimidate other users</Text>
        <Text style={styles.bulletItem}>• Post inappropriate, offensive, or explicit content</Text>
        <Text style={styles.bulletItem}>• Use the app for commercial purposes or solicitation</Text>
        <Text style={styles.bulletItem}>• Create fake or misleading profiles</Text>
        <Text style={styles.bulletItem}>• Attempt to manipulate the matching algorithm</Text>
        <Text style={styles.bulletItem}>• Engage in any form of discrimination</Text>

        <Text style={styles.sectionTitle}>5. Karma System</Text>
        <Text style={styles.paragraph}>
          BeSync uses a Karma Score to reward positive behavior. Violations may result in karma penalties, reduced visibility, or account suspension. The karma system is designed to promote genuine, respectful interactions.
        </Text>

        <Text style={styles.sectionTitle}>6. Subscription & Payments</Text>
        <Text style={styles.paragraph}>
          BeSync offers free and premium tiers. Premium subscriptions are billed through the App Store or Google Play. Refund policies follow the respective platform's terms. A portion of premium revenue is donated to charity ("Pay-to-Donate" model).
        </Text>

        <Text style={styles.sectionTitle}>7. Content Ownership</Text>
        <Text style={styles.paragraph}>
          You retain ownership of content you upload (photos, bio, messages). By uploading, you grant BeSync a limited, non-exclusive license to display this content within the app for the purpose of providing the service.
        </Text>

        <Text style={styles.sectionTitle}>8. Safety & Reporting</Text>
        <Text style={styles.paragraph}>
          We take safety seriously. You can report or block any user. Reports are reviewed within 24 hours. BeSync is not responsible for the behavior of its users in the real world. Always exercise caution when meeting people from online platforms.
        </Text>

        <Text style={styles.sectionTitle}>9. Limitation of Liability</Text>
        <Text style={styles.paragraph}>
          BeSync is provided "as is" without warranties. We are not liable for any indirect, incidental, or consequential damages. Our total liability is limited to the amount paid by you in the last 12 months.
        </Text>

        <Text style={styles.sectionTitle}>10. Termination</Text>
        <Text style={styles.paragraph}>
          We may suspend or terminate your account for violations of these Terms. You may delete your account at any time through Settings. Upon deletion, your data will be handled per our Privacy Policy (30-day permanent erasure).
        </Text>

        <Text style={styles.sectionTitle}>11. Governing Law</Text>
        <Text style={styles.paragraph}>
          These Terms are governed by the laws of the Netherlands. Disputes shall be resolved in the courts of Amsterdam, the Netherlands.
        </Text>

        <Text style={styles.sectionTitle}>12. Contact</Text>
        <Text style={styles.paragraph}>
          Questions about these Terms? Contact us at:{'\n'}
          legal@besync.app
        </Text>

        <View style={styles.bottomSpacer} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xl + 20,
    paddingBottom: SPACING.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  backButton: {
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
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
  },
  lastUpdated: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
    marginBottom: SPACING.lg,
    fontStyle: 'italic',
  },
  sectionTitle: {
    fontSize: FONT_SIZES.lg,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: SPACING.lg,
    marginBottom: SPACING.sm,
  },
  paragraph: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    lineHeight: 22,
    marginBottom: SPACING.sm,
  },
  bulletItem: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    lineHeight: 22,
    paddingLeft: SPACING.sm,
    marginBottom: 4,
  },
  bottomSpacer: {
    height: 80,
  },
});

export default TermsOfServiceScreen;
