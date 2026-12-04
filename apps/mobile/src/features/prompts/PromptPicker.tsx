// design: tokens-only
/**
 * Content of the prompt picker view: categories with the prompts not used yet. The screen owns
 * the root ScrollView so switching between views keeps the same element at the root.
 */
import React, { useMemo } from 'react';
import { TouchableOpacity, View } from 'react-native';
import type { PromptCategoryGroup, Prompt } from '../../api/prompts';
import { Icon, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { makeEditPromptsStyles } from '../../screens/main/editPrompts.styles';

type PromptPickerProps = Readonly<{
  categories: readonly PromptCategoryGroup[];
  usedPromptIds: readonly string[];
  onSelect: (prompt: Prompt) => void;
  onCancel: () => void;
}>;

export function PromptPicker({ categories, usedPromptIds, onSelect, onCancel }: PromptPickerProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeEditPromptsStyles(theme), [theme]);

  return (
    <>
      <View style={styles.pickerHeader}>
        <TouchableOpacity accessibilityRole="button" onPress={onCancel} style={styles.headerAction}>
          <Text variant="callout" color="primary">
            {t('prompts.back')}
          </Text>
        </TouchableOpacity>
        <Text variant="headline" accessibilityRole="header">
          {t('prompts.pickerTitle')}
        </Text>
        <View style={styles.headerAction} />
      </View>

      <Text variant="body" color="textSecondary" style={styles.pickerSubtitle}>
        {t('prompts.pickerSubtitle')}
      </Text>

      {categories.map((cat) => (
        <View key={cat.category} style={styles.categorySection}>
          <Text variant="headline" style={styles.categoryHeader}>
            {cat.emoji} {cat.label}
          </Text>
          {cat.prompts
            .filter((p) => !usedPromptIds.includes(p.id))
            .map((prompt) => (
              <TouchableOpacity
                accessibilityRole="button"
                key={prompt.id}
                style={styles.promptOption}
                onPress={() => onSelect(prompt)}
              >
                <Text variant="body" style={styles.promptOptionText}>
                  {prompt.text}
                </Text>
                <Icon name="plus" size={24} color="primary" />
              </TouchableOpacity>
            ))}
        </View>
      ))}

      <View style={styles.bottomSpacer} />
    </>
  );
}
