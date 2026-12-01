import React from 'react';
import { View } from 'react-native';
import { Icon, Text, useTheme, type IconName } from '../../../design';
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
        backgroundColor: colors.surfaceMuted,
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
          <Icon name={icon} size={16} color="textMuted" />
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
  /** A small icon before the title. */
  icon?: IconName;
  /** Shown between the header and the chips (the favorite interest). */
  lead?: React.ReactNode;
  /** Plain labels, in order: what a screen reader announces for the whole group. */
  labels: readonly string[];
  children: React.ReactNode;
}

/**
 * A header plus one readable group of pills. The header is read first, so the group label is just
 * the items ("178 cm, Wants kids"), not the title again. Renders nothing without content.
 */
function Section({ title, icon, lead, labels, children }: SectionProps) {
  const { colors, radius, space } = useTheme();
  if (labels.length === 0) return null;
  return (
    <View
      testID="detail-card"
      style={{
        marginBottom: space.lg,
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: space.md,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.xs }}>
        {icon ? (
          <View style={{ marginRight: space.xxs }}>
            <Icon name={icon} size={16} color="textMuted" />
          </View>
        ) : null}
        <Text variant="label" color="textMuted" accessibilityRole="header">
          {title}
        </Text>
      </View>
      <View accessible accessibilityLabel={labels.join(', ')}>
        {lead}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{children}</View>
      </View>
    </View>
  );
}

/** "Lives in Utrecht · 12 km away" as a card at the end of the profile. Nothing when empty. */
export function LocationCard({ lines }: { lines: readonly DetailChip[] }) {
  const { colors, radius, space } = useTheme();
  if (lines.length === 0) return null;
  const text = lines.map((l) => l.label).join(' · ');
  return (
    <View style={{ marginBottom: space.lg }}>
      <Text variant="label" color="textMuted" accessibilityRole="header" style={{ marginBottom: space.xs }}>
        {t('detailsView.location')}
      </Text>
      <View
        testID="details-location"
        accessible
        accessibilityLabel={t('detailsView.locationLabel', { items: lines.map((l) => l.label).join(', ') })}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radius.lg,
          padding: space.md,
        }}
      >
        <Icon name="location" size={20} color="textMuted" />
        <Text variant="body" style={{ marginLeft: space.sm, flexShrink: 1 }}>
          {text}
        </Text>
      </View>
    </View>
  );
}

/** Basics and Lifestyle: two small groups of icon chips. Each group renders nothing when empty. */
export function AboutGroups({ basics, lifestyle }: { basics: readonly DetailChip[]; lifestyle: readonly DetailChip[] }) {
  return (
    <>
      <Section title={t('detailsView.basics')} labels={basics.map((c) => c.label)}>
        {basics.map((chip) => (
          <Pill key={chip.key} label={chip.label} icon={chip.icon} />
        ))}
      </Section>
      <Section title={t('detailsView.lifestyle')} labels={lifestyle.map((c) => c.label)}>
        {lifestyle.map((chip) => (
          <Pill key={chip.key} label={chip.label} icon={chip.icon} />
        ))}
      </Section>
    </>
  );
}

/** "Loves Hiking": the favorite interest, highlighted above the rest of the interests. */
function FavoriteHighlight({ interest }: { interest: InterestChip }) {
  const { colors, radius, space } = useTheme();
  const label = t('detailsView.favorite', { interest: interest.label });
  return (
    <View
      testID="favorite-interest"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        maxWidth: '100%',
        backgroundColor: colors.primarySoft,
        borderRadius: radius.lg,
        paddingHorizontal: space.md,
        paddingVertical: space.sm,
        marginBottom: space.sm,
      }}
    >
      {interest.emoji ? (
        <Text variant="headline" style={{ marginRight: space.xs }} importantForAccessibility="no" accessibilityElementsHidden>
          {interest.emoji}
        </Text>
      ) : null}
      <Text variant="headline" color="onPrimarySoft" style={{ flexShrink: 1 }}>
        {label}
      </Text>
    </View>
  );
}

interface InterestsProps {
  interests: readonly InterestChip[];
  favorite: InterestChip | null;
}

/** Interests as emoji chips; the favorite, when there is one, leads as a highlight and is not repeated. */
export function InterestsSection({ interests, favorite }: InterestsProps) {
  const rest = favorite ? interests.filter((i) => i.key !== favorite.key) : interests;
  return (
    <Section
      title={t('detailsView.interests')}
      labels={[...(favorite ? [t('detailsView.favorite', { interest: favorite.label })] : []), ...rest.map((i) => i.label)]}
      lead={favorite ? <FavoriteHighlight interest={favorite} /> : null}
    >
      {rest.map((interest) => (
        <Pill key={interest.key} label={interest.label} emoji={interest.emoji} />
      ))}
    </Section>
  );
}

/** Qualities I value / causes I care about: emoji chips under a heading. */
export function ChipSection({ title, icon, items }: { title: string; icon?: IconName; items: readonly InterestChip[] }) {
  return (
    <Section title={title} icon={icon} labels={items.map((i) => i.label)}>
      {items.map((item) => (
        <Pill key={item.key} label={item.label} emoji={item.emoji} />
      ))}
    </Section>
  );
}
