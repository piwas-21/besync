import React, { useState } from 'react';
import { View } from 'react-native';
import type { Profile } from '../../../api';
import { Button, Card, Icon, PressableScale, Text, useTheme } from '../../../design';
import { t, type TranslationKey } from '../../../i18n';
import type { EditorAnchor } from '../editor/anchors';
import { buildCoaching, categoryAnchor, pickCoachStep, type CoachCategory, type CoachStep, type CoachVote } from './coachingModel';
import { useCoachFeedback } from './useCoachFeedback';

interface Props {
  profile: Profile;
  /** Photos now in the grid (the profile's own list can be older). */
  photoCount?: number;
  /** The signed-in account: feedback is stored per account. */
  userId: string | undefined;
  /** Scroll the editor to a row or section and flash it. */
  onJump: (anchor: EditorAnchor) => void;
}

const CATEGORY_LABEL: Record<CoachCategory['id'], TranslationKey> = {
  basics: 'editorV3.coach.category.basics',
  photos: 'editorV3.coach.category.photos',
  prompts: 'editorV3.coach.category.prompts',
  more: 'editorV3.coach.category.more',
};

/**
 * What to do next on the profile: four progress cards (Basics, Photos, Prompts, More about you)
 * that jump to their section, and one coaching card with the next concrete step. The card is asked
 * about once per visit ("Helpful" / "Not helpful") and never blocks the editor.
 */
export function CoachingSection({ profile, photoCount, userId, onJump }: Props) {
  const { space } = useTheme();
  const model = buildCoaching({ profile, photoCount });
  const { feedback, vote } = useCoachFeedback(userId);
  // At most one card per visit: once it is answered, no other step takes its place.
  const [answered, setAnswered] = useState<CoachVote | null>(null);
  const step = feedback && answered === null ? pickCoachStep(model.steps, feedback) : null;

  return (
    <View testID="coaching" style={{ marginTop: space.xl, gap: space.md }}>
      <Text variant="label" color="textSecondary" accessibilityRole="header" style={{ marginLeft: space.xs }}>
        {t('editorV3.coach.title')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {model.categories.map((category) => (
          <CategoryCard key={category.id} category={category} onPress={() => onJump(categoryAnchor(model, category.id))} />
        ))}
      </View>
      {answered !== null ? (
        <Text variant="callout" color="textSecondary" testID="coach-thanks" accessibilityLiveRegion="polite">
          {t('editorV3.coach.feedback.thanks')}
        </Text>
      ) : step ? (
        <CoachCard
          step={step}
          onGo={() => onJump(step.anchor)}
          onVote={(value) => {
            vote(step.id, value);
            setAnswered(value);
          }}
        />
      ) : feedback && model.steps.length === 0 ? (
        <Text variant="callout" color="textSecondary" testID="coach-all-done">
          {t('editorV3.coach.allDone')}
        </Text>
      ) : null}
    </View>
  );
}

function CategoryCard({ category, onPress }: { category: CoachCategory; onPress: () => void }) {
  const { colors, space, radius } = useTheme();
  const label = t(CATEGORY_LABEL[category.id]);
  const complete = category.done >= category.total;
  const ratio = category.total === 0 ? 0 : Math.min(1, category.done / category.total);
  return (
    <PressableScale
      testID={`coach-category-${category.id}`}
      accessibilityRole="button"
      accessibilityLabel={t('editorV3.coach.category.a11y', { label, done: category.done, total: category.total })}
      haptic="selection"
      onPress={onPress}
      style={{
        // Two per row with the gap between them; never narrower than a 44 pt target.
        flexBasis: '47%',
        flexGrow: 1,
        minHeight: 64,
        padding: space.md,
        gap: space.xs,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.xs }}>
        <Text variant="headline" style={{ flexShrink: 1 }}>
          {label}
        </Text>
        {complete ? <Icon name="checkCircle" size={20} weight="fill" color="onTrustSoft" /> : null}
      </View>
      <Text variant="callout" color="textSecondary">
        {category.done}/{category.total}
      </Text>
      <View style={{ height: 4, borderRadius: radius.full, backgroundColor: colors.surfaceMuted, overflow: 'hidden' }}>
        <View
          style={{
            height: 4,
            width: `${Math.round(ratio * 100)}%`,
            borderRadius: radius.full,
            backgroundColor: complete ? colors.trust : colors.primary,
          }}
        />
      </View>
    </PressableScale>
  );
}

function CoachCard({ step, onGo, onVote }: { step: CoachStep; onGo: () => void; onVote: (vote: CoachVote) => void }) {
  const { space } = useTheme();
  const text = t(step.label, { ordinal: step.ordinal ?? '' });
  return (
    <Card testID="coach-card" style={{ gap: space.sm }}>
      <Text variant="caption" color="textSecondary">
        {t('editorV3.coach.next')}
      </Text>
      <Text variant="headline">{text}</Text>
      <View style={{ alignItems: 'flex-start' }}>
        <Button
          testID="coach-go"
          label={t('editorV3.coach.go')}
          accessibilityLabel={t('editorV3.coach.go.a11y', { step: text })}
          size="sm"
          onPress={onGo}
        />
      </View>
      <View accessibilityRole="toolbar" accessibilityLabel={t('editorV3.coach.feedback.question')} style={{ flexDirection: 'row', gap: space.xs }}>
        <Button testID="coach-helpful" label={t('editorV3.coach.helpful')} variant="quiet" size="sm" onPress={() => onVote('helpful')} />
        <Button testID="coach-not-helpful" label={t('editorV3.coach.notHelpful')} variant="quiet" size="sm" onPress={() => onVote('not_helpful')} />
      </View>
    </Card>
  );
}
