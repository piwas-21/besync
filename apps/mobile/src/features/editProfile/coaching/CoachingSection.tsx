import React, { useState } from 'react';
import { View } from 'react-native';
import type { Profile } from '../../../api';
import { Icon, PressableScale, Text, useTheme, type IconName } from '../../../design';
import { t, type TranslationKey } from '../../../i18n';
import type { EditorAnchor } from '../editor/anchors';
import { SectionHeader } from '../editor/SectionHeader';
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
export function CoachingSection({ profile, photoCount, userId, onJump }: Readonly<Props>) {
  const { space } = useTheme();
  const model = buildCoaching({ profile, photoCount });
  const { feedback, vote } = useCoachFeedback(userId);
  // At most one card per visit: once it is answered, no other step takes its place.
  const [answered, setAnswered] = useState<CoachVote | null>(null);
  const step = feedback && answered === null ? pickCoachStep(model.steps, feedback) : null;

  const followUp = () => {
    if (answered !== null) {
      return (
        <Text variant="callout" color="textSecondary" testID="coach-thanks" accessibilityLiveRegion="polite">
          {t('editorV3.coach.feedback.thanks')}
        </Text>
      );
    }
    if (step) {
      return (
        <CoachCard
          step={step}
          onGo={() => onJump(step.anchor)}
          onVote={(value) => {
            vote(step.id, value);
            setAnswered(value);
          }}
        />
      );
    }
    if (feedback && model.steps.length === 0) {
      return (
        <Text variant="callout" color="textSecondary" testID="coach-all-done">
          {t('editorV3.coach.allDone')}
        </Text>
      );
    }
    return null;
  };

  return (
    <View testID="coaching" style={{ marginTop: space.xl }}>
      <SectionHeader title={t('editorV3.coach.title')} />
      <View style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {model.categories.map((category) => (
            <CategoryCard key={category.id} category={category} onPress={() => onJump(categoryAnchor(model, category.id))} />
          ))}
        </View>
        {followUp()}
      </View>
    </View>
  );
}

function CategoryCard({ category, onPress }: Readonly<{ category: CoachCategory; onPress: () => void }>) {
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

const FEEDBACK_SIZE = 44;

/**
 * One compact card: a duotone icon, the step with its one-line why, and a chevron (the whole row
 * is the button). Two quiet 44 pt thumb buttons sit at the bottom trailing edge.
 */
function CoachCard({ step, onGo, onVote }: Readonly<{ step: CoachStep; onGo: () => void; onVote: (vote: CoachVote) => void }>) {
  const { colors, space, radius, elevation } = useTheme();
  const text = t(step.label, { ordinal: step.ordinal ?? '' });
  const why = t(step.why);
  return (
    <View
      testID="coach-card"
      style={[
        elevation.card,
        {
          paddingTop: space.md,
          paddingHorizontal: space.md,
          paddingBottom: space.xxs,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
        },
      ]}
    >
      <PressableScale
        testID="coach-go"
        accessibilityRole="button"
        accessibilityLabel={t('editorV3.coach.go.a11y', { step: text })}
        onPress={onGo}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.primarySoft,
          }}
        >
          <Icon name={step.icon} size={24} weight="duotone" color="primary" />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="caption" color="textSecondary">
            {t('editorV3.coach.next')}
          </Text>
          <Text variant="headline" numberOfLines={2}>
            {text}
          </Text>
          <Text variant="callout" color="textSecondary" numberOfLines={2}>
            {why}
          </Text>
        </View>
        <Icon name="chevronRight" size={20} color="textMuted" />
      </PressableScale>
      <View
        accessibilityRole="toolbar"
        accessibilityLabel={t('editorV3.coach.feedback.question')}
        style={{ flexDirection: 'row', justifyContent: 'flex-end' }}
      >
        <ThumbVote testID="coach-helpful" icon="thumbsUp" label={t('editorV3.coach.helpful')} onPress={() => onVote('helpful')} />
        <ThumbVote
          testID="coach-not-helpful"
          icon="thumbsDown"
          label={t('editorV3.coach.notHelpful')}
          onPress={() => onVote('not_helpful')}
        />
      </View>
    </View>
  );
}

function ThumbVote({ icon, label, onPress, testID }: Readonly<{ icon: IconName; label: string; onPress: () => void; testID: string }>) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      haptic="selection"
      onPress={onPress}
      style={{ width: FEEDBACK_SIZE, height: FEEDBACK_SIZE, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name={icon} size={20} color="textSecondary" />
    </PressableScale>
  );
}
