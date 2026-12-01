import React from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Icon, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { useAnchors, type EditorAnchor } from './anchors';
import { HighlightFlash } from './HighlightFlash';

/** From this text scale the label sits above the value instead of beside it. */
export const STACK_FONT_SCALE = 1.3;

interface Props {
  label: string;
  /** What is saved, or null/empty for the muted placeholder ("Add"). */
  value: string | null;
  onPress: () => void;
  testID?: string;
  /** The deep-link anchor of this row: it is scrolled to and flashed when a link names it. */
  anchor?: EditorAnchor;
  /** Shown muted when there is no value; "Add" unless the row is a door to another screen. */
  placeholder?: string;
  /** T-219: the person hides this field from others; a small "Hidden" tag shows it. */
  hidden?: boolean;
}

/** One field of a settings group: label left, value right (truncated), chevron; at least 44pt tall. */
export function FieldRow({ label, value, onPress, testID, anchor, placeholder, hidden = false }: Props) {
  const { colors, space, radius } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { highlight } = useAnchors();
  const stacked = fontScale > STACK_FONT_SCALE;
  const empty = !value;
  const emptyText = placeholder ?? t('editProfile.add');
  const shown = empty ? emptyText : value;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={hidden ? `${label}, ${shown}, ${t('editorV3.hidden.a11y')}` : `${label}, ${shown}`}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 52,
        flexDirection: stacked ? 'column' : 'row',
        alignItems: stacked ? 'stretch' : 'center',
        justifyContent: 'space-between',
        gap: stacked ? space.xxs : space.sm,
        paddingVertical: space.xs,
        paddingHorizontal: space.md,
        backgroundColor: pressed ? colors.primarySoft : 'transparent',
      })}
    >
      <HighlightFlash active={anchor !== undefined && highlight === anchor} />
      <Text variant="body" style={stacked ? undefined : { flexShrink: 0, maxWidth: '45%' }}>
        {label}
      </Text>
      <View style={{ flex: stacked ? undefined : 1, flexDirection: 'row', alignItems: 'center', gap: space.xxs }}>
        {hidden ? (
          <View
            testID={testID ? `${testID}-hidden` : undefined}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.xxs,
              paddingHorizontal: space.xs,
              paddingVertical: space.xxs,
              borderRadius: radius.full,
              backgroundColor: colors.surfaceMuted,
            }}
          >
            <Icon name="hidden" size={16} color="textSecondary" />
            <Text variant="caption" color="textSecondary">
              {t('editorV3.hidden')}
            </Text>
          </View>
        ) : null}
        <Text
          variant="body"
          color={empty ? 'textMuted' : 'textSecondary'}
          numberOfLines={stacked ? 3 : 1}
          style={{ flex: 1, textAlign: stacked ? 'left' : 'right' }}
        >
          {shown}
        </Text>
        <Icon name="chevronRight" size={20} color="textMuted" />
      </View>
    </Pressable>
  );
}
