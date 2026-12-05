// design: tokens-only
import React from 'react';
import { View } from 'react-native';
import { Text, useTheme } from '../../design';
import { t, tp } from '../../i18n';
import { HelpLine, HelpSection } from './HelpSection';
import { HelpSearchField } from './HelpSearchField';
import { HelpTopicRow } from './HelpTopicRow';
import { StillHaveQuestion } from './StillHaveQuestion';
import { HELP_TOPICS, POPULAR_TOPIC_IDS, searchTopics, type HelpActionTarget, type HelpTopic } from './helpTopics';

interface Props {
  onAction: (target: HelpActionTarget) => void;
}

/** Emergency info first, then search, popular articles, the other topics and the contact card. */
export function GetHelpTab({ onAction }: Readonly<Props>) {
  const { space } = useTheme();
  const [query, setQuery] = React.useState('');
  const [openId, setOpenId] = React.useState<string | null>(null);
  const searching = query.trim().length > 0;

  const renderRows = (topics: readonly HelpTopic[]) =>
    topics.map((topic) => (
      <HelpTopicRow
        key={topic.id}
        topic={topic}
        expanded={openId === topic.id}
        onToggle={() => setOpenId((current) => (current === topic.id ? null : topic.id))}
        onAction={onAction}
      />
    ));

  const results = searching ? searchTopics(query) : [];
  const popular = HELP_TOPICS.filter((topic) => POPULAR_TOPIC_IDS.includes(topic.id));
  const more = HELP_TOPICS.filter((topic) => !POPULAR_TOPIC_IDS.includes(topic.id));

  return (
    <View>
      <HelpSection title={t('help.emergency.title')} testID="help-emergency">
        <HelpLine>{t('help.emergency.body')}</HelpLine>
      </HelpSection>

      <HelpSearchField value={query} onChange={setQuery} />

      {searching ? (
        <View style={{ marginTop: space.md }}>
          <Text variant="title2" accessibilityRole="header">
            {t('help.results.title')}
          </Text>
          {results.length > 0 ? (
            <>
              <Text variant="callout" color="textSecondary" accessibilityLiveRegion="polite">
                {tp('help.search.count', results.length, { count: results.length })}
              </Text>
              {renderRows(results)}
            </>
          ) : (
            <Text variant="body" color="textSecondary" style={{ marginTop: space.xs }} accessibilityLiveRegion="polite">
              {t('help.search.empty', { query: query.trim() })}
            </Text>
          )}
        </View>
      ) : (
        <>
          <View style={{ marginTop: space.md }}>
            <Text variant="title2" accessibilityRole="header">
              {t('help.popular.title')}
            </Text>
            {renderRows(popular)}
          </View>
          <View style={{ marginTop: space.lg }}>
            <Text variant="title2" accessibilityRole="header">
              {t('help.topics.title')}
            </Text>
            {renderRows(more)}
          </View>
        </>
      )}

      <View style={{ marginTop: space.lg }}>
        <StillHaveQuestion />
      </View>
    </View>
  );
}
