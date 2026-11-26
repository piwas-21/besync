/**
 * BeSync Privacy Policy Screen
 *
 * R3.1: GDPR compliant privacy policy accessible from Settings and Registration.
 * Rendered as ScrollView with markdown-like content.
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

interface PrivacyPolicyScreenProps {
  navigation?: any;
}

export const PrivacyPolicyScreen: React.FC<PrivacyPolicyScreenProps> = ({ navigation }) => {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} onPress={() => navigation?.goBack()}>
          <Text style={styles.backButton}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Privacy Policy</Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.lastUpdated}>Last updated: February 7, 2026</Text>

        <Text style={styles.sectionTitle}>1. Introduction</Text>
        <Text style={styles.paragraph}>
          BeSync ("we", "our", or "us") is committed to protecting your privacy. This Privacy Policy explains how we collect, use, disclose, and safeguard your personal data when you use the BeSync mobile application and related services.
        </Text>
        <Text style={styles.paragraph}>
          We process your data in accordance with the General Data Protection Regulation (GDPR) and applicable data protection laws. By using BeSync, you agree to the practices described in this policy.
        </Text>

        <Text style={styles.sectionTitle}>2. Data We Collect</Text>
        <Text style={styles.subTitle}>2.1 Information You Provide</Text>
        <Text style={styles.bulletItem}>• Name, date of birth, gender, and biography</Text>
        <Text style={styles.bulletItem}>• Email address and phone number</Text>
        <Text style={styles.bulletItem}>• Profile photos</Text>
        <Text style={styles.bulletItem}>• Dating preferences and intentions</Text>
        <Text style={styles.bulletItem}>• Messages sent through the app</Text>

        <Text style={styles.subTitle}>2.2 Automatically Collected Data</Text>
        <Text style={styles.bulletItem}>• Device information (model, OS version)</Text>
        <Text style={styles.bulletItem}>• IP address and approximate location</Text>
        <Text style={styles.bulletItem}>• App usage patterns and interaction data</Text>
        <Text style={styles.bulletItem}>• Push notification tokens</Text>

        <Text style={styles.sectionTitle}>3. How We Use Your Data</Text>
        <Text style={styles.paragraph}>
          We use your personal data for the following purposes:
        </Text>
        <Text style={styles.bulletItem}>• To create and manage your account</Text>
        <Text style={styles.bulletItem}>• To provide the discovery and matching service</Text>
        <Text style={styles.bulletItem}>• To facilitate communication between matched users</Text>
        <Text style={styles.bulletItem}>• To ensure safety and prevent abuse</Text>
        <Text style={styles.bulletItem}>• To improve our services and user experience</Text>
        <Text style={styles.bulletItem}>• To send you service-related notifications</Text>

        <Text style={styles.sectionTitle}>4. Legal Basis (GDPR Art. 6)</Text>
        <Text style={styles.paragraph}>
          We process your data based on: (a) your explicit consent, (b) performance of our contract with you, (c) compliance with legal obligations, and (d) our legitimate interests in providing a safe dating service.
        </Text>

        <Text style={styles.sectionTitle}>5. Data Sharing</Text>
        <Text style={styles.paragraph}>
          We do not sell your personal data. We may share limited data with:
        </Text>
        <Text style={styles.bulletItem}>• Other users (profile information you choose to share)</Text>
        <Text style={styles.bulletItem}>• Service providers (hosting, analytics, safety moderation)</Text>
        <Text style={styles.bulletItem}>• Law enforcement (when required by law)</Text>

        <Text style={styles.sectionTitle}>6. Your Rights (GDPR)</Text>
        <Text style={styles.paragraph}>
          Under GDPR, you have the following rights:
        </Text>
        <Text style={styles.bulletItem}>• Right of Access (Art. 15): Request a copy of your personal data</Text>
        <Text style={styles.bulletItem}>• Right to Rectification (Art. 16): Correct inaccurate data</Text>
        <Text style={styles.bulletItem}>• Right to Erasure (Art. 17): Request deletion of your data</Text>
        <Text style={styles.bulletItem}>• Right to Restrict Processing (Art. 18)</Text>
        <Text style={styles.bulletItem}>• Right to Data Portability (Art. 20): Export your data</Text>
        <Text style={styles.bulletItem}>• Right to Object (Art. 21)</Text>
        <Text style={styles.paragraph}>
          You can exercise these rights through Settings → Privacy & Safety, or by contacting us at privacy@besync.app.
        </Text>

        <Text style={styles.sectionTitle}>7. Data Retention</Text>
        <Text style={styles.paragraph}>
          We retain your personal data for as long as your account is active. After account deletion, data is permanently erased within 30 days. Anonymized analytics data may be retained longer.
        </Text>

        <Text style={styles.sectionTitle}>8. Data Security</Text>
        <Text style={styles.paragraph}>
          We implement industry-standard security measures including encryption in transit (TLS 1.3), encrypted storage (AES-256), and regular security audits. However, no system is 100% secure.
        </Text>

        <Text style={styles.sectionTitle}>9. Children's Privacy</Text>
        <Text style={styles.paragraph}>
          BeSync is strictly for users aged 18 and older. We do not knowingly collect data from anyone under 18. If we discover such data, it will be deleted immediately.
        </Text>

        <Text style={styles.sectionTitle}>10. Contact</Text>
        <Text style={styles.paragraph}>
          Data Controller: BeSync B.V.{'\n'}
          Email: privacy@besync.app{'\n'}
          {'\n'}
          You have the right to lodge a complaint with your local Data Protection Authority.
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
  subTitle: {
    fontSize: FONT_SIZES.md,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: SPACING.sm,
    marginBottom: SPACING.xs,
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

export default PrivacyPolicyScreen;
