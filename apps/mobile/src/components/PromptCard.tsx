/**
 * PromptCard Component
 *
 * Displays a single prompt answer on a profile.
 * Used in both ProfileScreen (own) and DiscoverScreen (others').
 *
 * Depth-gradient visual: category determines accent color strip.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { COLORS, SPACING, FONT_SIZES } from '../constants';
import type { ProfilePrompt } from '../api/prompts';

const CATEGORY_COLORS: Record<string, string> = {
  LIGHT_FUN: '#06B6D4',       // Cyan
  INTENTIONS: '#8B5CF6',      // Violet
  LIFESTYLE: '#10B981',       // Emerald
  VALUES_BELIEFS: '#F59E0B',  // Amber
  SOUL_WINDOW: '#EC4899',     // Pink
};

const CATEGORY_EMOJI: Record<string, string> = {
  LIGHT_FUN: '🌊',
  INTENTIONS: '🎯',
  LIFESTYLE: '🌍',
  VALUES_BELIEFS: '💭',
  SOUL_WINDOW: '🌟',
};

interface PromptCardProps {
  promptAnswer: ProfilePrompt;
  onPress?: () => void;
  showCategory?: boolean;
}

export const PromptCard: React.FC<PromptCardProps> = ({
  promptAnswer,
  onPress,
  showCategory = true,
}) => {
  const category = promptAnswer.prompt.category;
  const accentColor = CATEGORY_COLORS[category] ?? COLORS.primary;
  const emoji = CATEGORY_EMOJI[category] ?? '✨';

  const content = (
    <View style={[styles.container, { borderLeftColor: accentColor }]}>
      {/* Prompt question */}
      <Text style={styles.questionText}>
        {emoji} {promptAnswer.prompt.text}
      </Text>

      {/* Answer */}
      <Text style={styles.answerText}>{promptAnswer.answer}</Text>

      {/* Category badge */}
      {showCategory && (
        <View style={[styles.categoryBadge, { backgroundColor: accentColor + '20' }]}>
          <Text style={[styles.categoryText, { color: accentColor }]}>
            {category.replace(/_/g, ' ')}
          </Text>
        </View>
      )}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${promptAnswer.prompt.text}. ${promptAnswer.answer}`} activeOpacity={0.7} onPress={onPress}>
        {content}
      </TouchableOpacity>
    );
  }

  return content;
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    borderLeftWidth: 3,
  },
  questionText: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    marginBottom: SPACING.sm,
    fontWeight: '500',
  },
  answerText: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textPrimary,
    lineHeight: 22,
    fontWeight: '400',
  },
  categoryBadge: {
    alignSelf: 'flex-start',
    borderRadius: 6,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    marginTop: SPACING.sm,
  },
  categoryText: {
    fontSize: FONT_SIZES.xs,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
});

export default PromptCard;
