import React from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Icon, Text, useTheme, type IconName } from '../../../design';
import { t } from '../../../i18n';
import { useAnchors, type EditorAnchor } from './anchors';
import { HighlightFlash } from './HighlightFlash';

/** From this text scale the label sits above the value instead of beside it. */
export const STACK_FONT_SCALE = 1.3;

/** Leading icon size, and the gap after it: the label starts at padding + icon + gap (16 + 20 + 12). */
export const ROW_ICON_SIZE = 20;
export const ROW_PADDING = 16;
export const ROW_ICON_GAP = 12;
export const ROW_MIN_HEIGHT = 56;
/** Where the label starts inside the card; hairlines between rows start here. */
export const ROW_LABEL_INSET = ROW_PADDING + ROW_ICON_SIZE + ROW_ICON_GAP;

interface Props {
  label: string;
  /** The attribute's literal icon from `design/icons.ts` (regular weight). */
  icon: IconName;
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

/**
 * One field of a settings group: icon, label, value (primary colour when set, muted when empty,
 * never bold) and a chevron on one centre line; at least 56 pt tall with 16 pt side padding.
 */
export function FieldRow({ label, icon, value, onPress, testID, anchor, placeholder, hidden = false }: Readonly<Props>) {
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
        minHeight: ROW_MIN_HEIGHT,
        flexDirection: 'row',
        alignItems: 'center',
        gap: ROW_ICON_GAP,
        paddingVertical: space.xs,
        paddingHorizontal: ROW_PADDING,
        backgroundColor: pressed ? colors.primarySoft : 'transparent',
      })}
    >
      <HighlightFlash active={anchor !== undefined && highlight === anchor} />
      <Icon name={icon} size={ROW_ICON_SIZE} color="textSecondary" />
      <View
        style={{
          flex: 1,
          flexDirection: stacked ? 'column' : 'row',
          alignItems: stacked ? 'stretch' : 'center',
          gap: stacked ? space.xxs : space.sm,
        }}
      >
        <Text variant="body" style={stacked ? undefined : { flexShrink: 0, maxWidth: '62%' }}>
          {label}
        </Text>
        <View style={{ flex: stacked ? undefined : 1, flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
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
            color={empty ? 'textMuted' : 'text'}
            numberOfLines={stacked ? 3 : 1}
            style={{ flex: 1, textAlign: stacked ? 'left' : 'right' }}
          >
            {shown}
          </Text>
        </View>
      </View>
      <Icon name="chevronRight" size={ROW_ICON_SIZE} color="textMuted" />
    </Pressable>
  );
}
