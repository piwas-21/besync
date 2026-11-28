import React from 'react';
import { View } from 'react-native';
import type { OpeningContext } from '../../api/discover';
import { Card, Icon, Text, useTheme } from '../../design';
import { openingCopy } from './threadLogic';

interface Props {
  context: OpeningContext;
  me: string | undefined;
  otherName: string;
}

/** At the start of the thread: what started this match (the liked photo/answer and the note). */
export function OpeningContextCard({ context, me, otherName }: Props) {
  const { space } = useTheme();
  const copy = openingCopy(context, me, otherName);
  return (
    <Card style={{ marginHorizontal: space.lg, marginVertical: space.md }} testID="opening-context">
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Icon name="heart" size={16} color="primary" />
        <Text variant="label" color="textSecondary" style={{ marginLeft: space.xs, flex: 1 }}>
          {copy.title}
        </Text>
      </View>
      {copy.noteLabel ? (
        <View style={{ marginTop: space.xs }}>
          <Text variant="caption" color="textMuted">
            {copy.noteLabel}
          </Text>
          <Text variant="prompt" style={{ marginTop: space.xxs }}>
            {`“${context.note}”`}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}
