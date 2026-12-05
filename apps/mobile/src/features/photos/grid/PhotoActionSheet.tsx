import React, { useRef } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { Sheet, useTheme } from '../../../design';
import { t } from '../../../i18n';
import type { PhotoRecord } from '../../../api/photos';
import { SheetAction } from './SheetAction';

export type PhotoSheetAction = 'replace' | 'makeMain' | 'remove';

interface Props {
  /** The photo the sheet is about, or null while closed. */
  target: { photo: PhotoRecord; index: number } | null;
  onClose: () => void;
  /** Runs after the sheet is gone, so a toast or a second sheet is never hidden behind it. */
  onAction: (action: PhotoSheetAction, photo: PhotoRecord) => void;
}

/** Tap on a photo: its thumbnail with Replace, Make main (not for the main photo) and Remove. */
export function PhotoActionSheet({ target, onClose, onAction }: Readonly<Props>) {
  const { colors, radius, space } = useTheme();
  const chosen = useRef<{ action: PhotoSheetAction; photo: PhotoRecord } | null>(null);
  // The last target stays rendered while the sheet slides away.
  const shown = useRef(target);
  if (target) shown.current = target;
  const current = target ?? shown.current;

  const choose = (action: PhotoSheetAction) => {
    if (!current) return;
    chosen.current = { action, photo: current.photo };
    onClose();
  };

  const afterDismiss = () => {
    const picked = chosen.current;
    chosen.current = null;
    if (picked) onAction(picked.action, picked.photo);
  };

  return (
    <Sheet
      visible={target !== null}
      onClose={onClose}
      onDismiss={afterDismiss}
      title={current ? t('editProfile.photos.sheetTitle', { n: current.index + 1 }) : ''}
      closeLabel={t('common.close')}
    >
      {current ? (
        <>
          <View style={{ alignItems: 'center', marginBottom: space.sm }}>
            <Image
              source={{ uri: current.photo.url }}
              accessible={false}
              contentFit="cover"
              style={{ width: 96, height: 128, borderRadius: radius.md, backgroundColor: colors.surface }}
            />
          </View>
          <SheetAction icon="refresh" label={t('editProfile.photos.action.replace')} onPress={() => choose('replace')} />
          {current.index > 0 ? (
            <SheetAction icon="star" label={t('editProfile.photos.action.makeMain')} onPress={() => choose('makeMain')} />
          ) : null}
          <SheetAction
            icon="delete"
            destructive
            label={t('editProfile.photos.action.remove')}
            onPress={() => choose('remove')}
          />
        </>
      ) : null}
    </Sheet>
  );
}
