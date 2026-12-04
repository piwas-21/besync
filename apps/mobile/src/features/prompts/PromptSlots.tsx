// design: tokens-only
/**
 * Content of the main prompts view: the title and the 3 prompt slots (filled or empty). The
 * screen owns the root ScrollView.
 */
import React, { useMemo } from 'react';
import { TouchableOpacity, View } from 'react-native';
import type { ProfilePrompt } from '../../api/prompts';
import { Icon, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { makeEditPromptsStyles } from '../../screens/main/editPrompts.styles';
import { MAX_WRITTEN_PROMPTS } from './limits';

const SLOTS = [0, 1, 2];

type PromptSlotsProps = Readonly<{
  myPrompts: readonly ProfilePrompt[];
  onSlotPress: (slot: number) => void;
  onRemove: (slot: number) => void;
}>;

export function PromptSlots({ myPrompts, onSlotPress, onRemove }: PromptSlotsProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeEditPromptsStyles(theme), [theme]);

  return (
    <>
      <View style={styles.headerSection}>
        <Text variant="title1" accessibilityRole="header" style={styles.headerTitle}>
          {t('prompts.title')}
        </Text>
        <Text variant="body" color="textSecondary">
          {t('prompts.subtitle', { max: MAX_WRITTEN_PROMPTS })}
        </Text>
      </View>

      {/* 3 prompt slots */}
      {SLOTS.map((slot) => {
        const existing = myPrompts.find((p) => p.order === slot);

        if (existing) {
          return (
            <View key={slot} style={styles.filledSlot}>
              <View style={styles.filledSlotContent}>
                <Text variant="callout" color="textSecondary" style={styles.filledQuestion}>
                  {existing.prompt.text}
                </Text>
                <Text variant="body">{existing.answer}</Text>
              </View>
              <View style={styles.slotActions}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={t('prompts.edit', { text: existing.prompt.text })}
                  style={styles.slotAction}
                  onPress={() => onSlotPress(slot)}
                >
                  <Icon name="edit" size={20} />
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={t('prompts.remove', { text: existing.prompt.text })}
                  style={styles.slotAction}
                  onPress={() => onRemove(slot)}
                >
                  <Icon name="close" size={20} color="danger" />
                </TouchableOpacity>
              </View>
            </View>
          );
        }

        return (
          <TouchableOpacity
            accessibilityRole="button"
            key={slot}
            style={styles.emptySlot}
            onPress={() => onSlotPress(slot)}
          >
            <Icon name="plus" size={24} color="primary" />
            <Text variant="body" color="textSecondary">
              {t('prompts.add')}
            </Text>
          </TouchableOpacity>
        );
      })}

      <View style={styles.bottomSpacer} />
    </>
  );
}
