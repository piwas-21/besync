/**
 * One-time, neutral analytics opt-in prompt. Shown only when analytics is configured and the
 * server has no answer yet. Both choices look the same (nothing is pre-selected or emphasised);
 * dismissing counts as "No thanks". The answer is stored server-side, so it never shows again.
 */

import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { COLORS, SPACING, FONT_SIZES } from '../constants';
import { useAnalyticsConsent } from '../hooks/useAnalyticsConsent';

export const AnalyticsConsentPrompt: React.FC = () => {
  const { available, loaded, answered, saving, setGranted } = useAnalyticsConsent();
  const [hidden, setHidden] = React.useState(false);

  const visible = available && loaded && !answered && !hidden;

  const answer = async (granted: boolean) => {
    // Hide first: a failed save simply asks again on the next launch.
    setHidden(true);
    await setGranted(granted);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => answer(false)}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.title}>Help improve BeSync?</Text>
          <Text style={styles.body}>Anonymous usage stats. Off by default.</Text>
          <View style={styles.row}>
            <TouchableOpacity
              style={styles.button}
              onPress={() => answer(true)}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel="Allow anonymous usage stats"
            >
              <Text style={styles.buttonText}>Allow</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.button}
              onPress={() => answer(false)}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel="No thanks"
            >
              <Text style={styles.buttonText}>No thanks</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: SPACING.lg,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZES.lg,
    fontWeight: '600',
    marginBottom: SPACING.sm,
  },
  body: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZES.md,
    marginBottom: SPACING.lg,
  },
  row: { flexDirection: 'row', gap: SPACING.md },
  button: {
    flex: 1,
    paddingVertical: SPACING.md,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: COLORS.surfaceLight,
  },
  buttonText: { color: COLORS.textPrimary, fontSize: FONT_SIZES.md, fontWeight: '500' },
});
