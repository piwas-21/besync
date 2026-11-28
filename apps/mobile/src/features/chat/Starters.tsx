import React from 'react';
import { ScrollView } from 'react-native';
import { Chip, useTheme } from '../../design';

interface Props {
  starters: string[];
  onPick: (text: string) => void;
}

/** Openers from what started the match; a tap puts the text in the composer (never sends). */
export function Starters({ starters, onPick }: Props) {
  const { space } = useTheme();
  if (starters.length === 0) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingHorizontal: space.sm, paddingVertical: space.xs, gap: space.xs }}
      testID="starters"
    >
      {starters.map((text) => (
        <Chip key={text} label={text} onPress={() => onPick(text)} accessibilityHint="Puts this text in your message" />
      ))}
    </ScrollView>
  );
}
