import React from 'react';
import { View } from 'react-native';
import { Icon, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import type { DetailChip, InterestChip } from './detailsModel';

/** A quiet, non-interactive pill: it is read, not pressed. The emoji is decorative. */
function Pill({ label, icon, emoji }: { label: string; icon?: DetailChip['icon']; emoji?: string | null }) {
  const { colors, radius, space } = useTheme();
  return (
    <View
      testID="detail-pill"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        // Long job titles (100) and city names (85) wrap inside the pill instead of running off screen.
        maxWidth: '100%',
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.full,
        paddingHorizontal: space.sm,
        paddingVertical: space.xxs,
        marginRight: space.xs,
        marginBottom: space.xs,
      }}
    >
      {icon ? (
        <View style={{ marginRight: space.xxs }}>
          <Icon name={icon} size={14} color="textMuted" />
        </View>
      ) : null}
      {emoji ? (
        <Text variant="label" style={{ marginRight: space.xxs }} importantForAccessibility="no" accessibilityElementsHidden>
          {emoji}
        </Text>
      ) : null}
      <Text variant="label" style={{ flexShrink: 1 }}>
        {label}
      </Text>
    </View>
  );
}

interface SectionProps {
  title: string;
  /** Plain labels, in order: what a screen reader announces for the whole group. */
  labels: readonly string[];
  children: React.ReactNode;
}

/**
 * A header plus one readable group of pills. The header is read first, so the group label is just
 * the items ("178 cm, Wants kids"), not the title again. Renders nothing without content.
 */
function Section({ title, labels, children }: SectionProps) {
  const { space } = useTheme();
  if (labels.length === 0) return null;
  return (
    <View style={{ marginBottom: space.lg }}>
      <Text variant="label" color="textMuted" accessibilityRole="header" style={{ marginBottom: space.xs }}>
        {title}
      </Text>
      <View accessible accessibilityLabel={labels.join(', ')} style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {children}
      </View>
    </View>
  );
}

/** "Lives in Utrecht", "12 km away" as small lines with an icon. Nothing when empty. */
export function LocationLines({ lines }: { lines: readonly DetailChip[] }) {
  const { space } = useTheme();
  if (lines.length === 0) return null;
  return (
    <View
      testID="details-location"
      accessible
      accessibilityLabel={t('detailsView.locationLabel', { items: lines.map((l) => l.label).join(', ') })}
      style={{ marginBottom: space.md }}
    >
      {lines.map((line) => (
        <View key={line.key} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.xxs }}>
          {line.icon ? <Icon name={line.icon} size={16} color="textMuted" /> : null}
          <Text variant="callout" color="textMuted" style={{ marginLeft: space.xs, flexShrink: 1 }}>
            {line.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function AboutMeSection({ chips }: { chips: readonly DetailChip[] }) {
  return (
    <Section title={t('detailsView.aboutMe')} labels={chips.map((c) => c.label)}>
      {chips.map((chip) => (
        <Pill key={chip.key} label={chip.label} icon={chip.icon} />
      ))}
    </Section>
  );
}

export function InterestsSection({ interests }: { interests: readonly InterestChip[] }) {
  return (
    <Section title={t('detailsView.interests')} labels={interests.map((i) => i.label)}>
      {interests.map((interest) => (
        <Pill key={interest.key} label={interest.label} emoji={interest.emoji} />
      ))}
    </Section>
  );
}

export function WordsSection({ title, words }: { title: string; words: readonly string[] }) {
  return (
    <Section title={title} labels={words}>
      {words.map((word) => (
        <Pill key={word} label={word} />
      ))}
    </Section>
  );
}
