import React from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { Icon, PressableScale, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { formatTextPreview } from '../fields/formatFieldValue';
import { useAnchors } from './anchors';
import { HighlightFlash } from './HighlightFlash';
import { SectionHeader } from './SectionHeader';

/** The bio shows this many lines, then "more". */
export const BIO_PREVIEW_LINES = 4;
/** About how many characters of body text fit on one line of the card at phone width. */
const CHARS_PER_LINE = 38;

/** True when the text is longer than the preview shows: more than 4 lines, counting line breaks. */
export function bioNeedsMore(bio: string): boolean {
  const lines = bio
    .trim()
    .split(/\r?\n/)
    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / CHARS_PER_LINE)), 0);
  return lines > BIO_PREVIEW_LINES;
}

interface Props {
  /** The saved bio ('' or undefined when none). */
  bio: string | null | undefined;
  onPress: () => void;
}

/**
 * The bio in its own card (not a crammed row): a "Bio" header, the full text in body style up to
 * four lines then "more", and a tap to edit. An empty bio shows a warm line with an icon instead.
 */
export function BioCard({ bio, onPress }: Readonly<Props>) {
  const { colors, space, radius, elevation } = useTheme();
  const { highlight, report } = useAnchors();
  const text = bio?.trim() ?? '';
  const empty = text.length === 0;
  const label = t('editProfile.row.bio');
  const placeholder = t('editorV3.bio.placeholder');
  const flat = formatTextPreview(text);

  const onLayout = (event: LayoutChangeEvent) => {
    const y = event.nativeEvent.layout.y;
    report('bio', () => y);
  };

  return (
    <View testID="section-bio" style={{ marginTop: space.xl }} onLayout={onLayout}>
      <SectionHeader title={label} />
      <PressableScale
        testID="row-bio"
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${flat ?? placeholder}`}
        accessibilityHint={t('editorV3.bio.hint')}
        onPress={onPress}
        style={[
          elevation.card,
          {
            minHeight: 56,
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: space.sm,
            padding: space.md,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            overflow: 'hidden',
          },
        ]}
      >
        <HighlightFlash active={highlight === 'bio'} borderRadius={radius.lg} />
        {empty ? (
          <>
            <Icon name="edit" size={20} color="textSecondary" />
            <Text variant="body" color="textMuted" style={{ flex: 1 }}>
              {placeholder}
            </Text>
          </>
        ) : (
          <View style={{ flex: 1, gap: space.xxs }}>
            <Text variant="body" numberOfLines={BIO_PREVIEW_LINES} testID="bio-text">
              {text}
            </Text>
            {bioNeedsMore(text) ? (
              <Text variant="label" color="textSecondary" testID="bio-more">
                {t('editorV3.bio.more')}
              </Text>
            ) : null}
          </View>
        )}
        <Icon name="chevronRight" size={20} color="textMuted" />
      </PressableScale>
    </View>
  );
}
