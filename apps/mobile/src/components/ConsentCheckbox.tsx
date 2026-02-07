/**
 * Consent Checkbox Component
 *
 * R3.5: GDPR-compliant consent checkbox for registration flow.
 * Must have explicit opt-in (no pre-checked boxes per GDPR).
 * Links to Privacy Policy and Terms of Service.
 */

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Linking,
} from 'react-native';
import { COLORS, SPACING, FONT_SIZES } from '../constants';

interface ConsentCheckboxProps {
  checked: boolean;
  onToggle: (checked: boolean) => void;
  label?: string;
  onPrivacyPress?: () => void;
  onTermsPress?: () => void;
}

export const ConsentCheckbox: React.FC<ConsentCheckboxProps> = ({
  checked,
  onToggle,
  onPrivacyPress,
  onTermsPress,
}) => {
  return (
    <TouchableOpacity
      style={styles.container}
      onPress={() => onToggle(!checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel="I agree to the Privacy Policy and Terms of Service"
    >
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        {checked && <Text style={styles.checkmark}>✓</Text>}
      </View>
      <Text style={styles.label}>
        I agree to the{' '}
        <Text
          style={styles.link}
          onPress={(e) => {
            e.stopPropagation?.();
            onPrivacyPress?.();
          }}
        >
          Privacy Policy
        </Text>
        {' '}and{' '}
        <Text
          style={styles.link}
          onPress={(e) => {
            e.stopPropagation?.();
            onTermsPress?.();
          }}
        >
          Terms of Service
        </Text>
      </Text>
    </TouchableOpacity>
  );
};

interface MarketingConsentProps {
  checked: boolean;
  onToggle: (checked: boolean) => void;
}

export const MarketingConsent: React.FC<MarketingConsentProps> = ({
  checked,
  onToggle,
}) => {
  return (
    <TouchableOpacity
      style={styles.container}
      onPress={() => onToggle(!checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel="I want to receive marketing emails"
    >
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        {checked && <Text style={styles.checkmark}>✓</Text>}
      </View>
      <Text style={styles.label}>
        I'd like to receive updates and tips from BeSync (optional)
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 1,
  },
  checkboxChecked: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  label: {
    flex: 1,
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  link: {
    color: COLORS.primary,
    textDecorationLine: 'underline',
  },
});

export default ConsentCheckbox;
