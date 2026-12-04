// design: tokens-only
import React from 'react';
import { View } from 'react-native';
import { Button, Icon, PressableScale, Text, minTouchTarget, useTheme } from '../../design';
import { t } from '../../i18n';
import { HelpLine } from './HelpSection';
import type { HelpActionTarget, HelpTopic } from './helpTopics';

interface Props {
  topic: HelpTopic;
  expanded: boolean;
  onToggle: () => void;
  onAction: (target: HelpActionTarget) => void;
}

/** A topic as a row (title and a one-line subtitle) that expands into its article in place. */
export function HelpTopicRow({ topic, expanded, onToggle, onAction }: Readonly<Props>) {
  const { colors, space } = useTheme();
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={t(topic.title)}
        accessibilityHint={t(expanded ? 'help.topic.collapse' : 'help.topic.expand')}
        accessibilityState={{ expanded }}
        testID={`help-topic-${topic.id}`}
        onPress={onToggle}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: minTouchTarget,
          paddingVertical: space.sm,
          gap: space.sm,
        }}
      >
        <Icon name={topic.icon} size={20} color="primary" />
        <View style={{ flex: 1 }}>
          <Text variant="headline">{t(topic.title)}</Text>
          <Text variant="callout" color="textSecondary" numberOfLines={1}>
            {t(topic.subtitle)}
          </Text>
        </View>
        <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={20} color="textMuted" />
      </PressableScale>
      {expanded ? (
        <View style={{ gap: space.xs, paddingBottom: space.md }} testID={`help-article-${topic.id}`}>
          {topic.body.map((key) => (
            <HelpLine key={key}>{t(key)}</HelpLine>
          ))}
          {topic.actions.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.xs }}>
              {topic.actions.map((action, index) => (
                <Button
                  key={action.target}
                  label={t(action.label)}
                  icon={action.icon}
                  size="sm"
                  variant={index === 0 ? 'secondary' : 'quiet'}
                  onPress={() => onAction(action.target)}
                />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
