import React from 'react';
import { ActivityIndicator } from 'react-native';
import { Icon, PressableScale, useTheme } from '../../../design';
import { t } from '../../../i18n';

interface Props {
  /** A photo is being added into this slot. */
  uploading: boolean;
  onPress: () => void;
}

/** A soft "+" tile: surface fill, hairline border, the plus centred. Not draggable; tapping adds a photo. */
export function EmptySlot({ uploading, onPress }: Readonly<Props>) {
  const { colors, radius } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={t('editProfile.photos.emptySlot')}
      accessibilityState={{ disabled: uploading, busy: uploading }}
      disabled={uploading}
      onPress={onPress}
      style={{
        width: '100%',
        aspectRatio: 3 / 4,
        borderRadius: radius.md,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {uploading ? <ActivityIndicator color={colors.primary} /> : <Icon name="plus" size={24} color="textSecondary" />}
    </PressableScale>
  );
}
