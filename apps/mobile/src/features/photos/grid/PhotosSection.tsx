import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { MAX_PHOTOS, type PhotoRecord } from '../../../api/photos';
import { useAuth } from '../../../contexts/AuthContext';
import { Button, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import type { PhotoSource } from '../../../utils/pickImage';
import { AddPhotoSheet } from './AddPhotoSheet';
import { confirmMainPhotoChange } from './confirmMainChange';
import { PhotoActionSheet, type PhotoSheetAction } from './PhotoActionSheet';
import { PhotoGrid } from './PhotoGrid';
import { usePhotoGrid } from './usePhotoGrid';

/** Where the picked photo goes: a new slot, or in place of an existing photo. */
type AddTarget = { kind: 'add' } | { kind: 'replace'; photoId: string };

interface Props {
  /** The photos changed after the first load (the editor's Preview is then out of date). */
  onChanged?: () => void;
  /** How many photos the grid shows now (the coaching card counts them). */
  onCountChange?: (count: number) => void;
  /** Filled with a function that sends a pending photo removal now (the Undo window ends early). */
  commitRef?: React.MutableRefObject<(() => Promise<void>) | null>;
  /** Runs before the first upload (onboarding creates the profile there). */
  prepare?: () => Promise<void>;
  /** Replaces the editor's header and tip (onboarding has its own copy above the grid). */
  hideHeader?: boolean;
}

/** The Photos block of the profile editor: header with the count, tip, grid and its two sheets. */
export function PhotosSection({ onChanged, onCountChange, commitRef, prepare, hideHeader = false }: Readonly<Props>) {
  const { colors, space } = useTheme();
  const { user, refreshUser } = useAuth();
  const verified = Boolean(user?.photoVerified);
  const grid = usePhotoGrid({
    verified,
    confirmMainChange: confirmMainPhotoChange,
    onMainChanged: () => void refreshUser(),
    onRemovalCommitted: onChanged,
    prepare,
  });
  const { commitPending } = grid;
  useEffect(() => {
    if (commitRef) commitRef.current = commitPending;
    return () => {
      if (commitRef) commitRef.current = null;
    };
  }, [commitRef, commitPending]);

  const photoCount = grid.photos.length;
  useEffect(() => {
    if (!grid.isLoading) onCountChange?.(photoCount);
    // Only a change of the count matters, not a new callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoCount, grid.isLoading]);

  const seenFirstLoad = useRef(false);
  useEffect(() => {
    if (grid.isLoading) return;
    if (!seenFirstLoad.current) {
      seenFirstLoad.current = true;
      return;
    }
    onChanged?.();
    // Only a change of the list counts, not a new callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid.photos, grid.isLoading]);

  const [photoSheet, setPhotoSheet] = useState<{ photo: PhotoRecord; index: number } | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  // A ref: the sheet closes (visible false) before the picked source arrives, and the target must survive that.
  const addTarget = useRef<AddTarget>({ kind: 'add' });

  const openAdd = useCallback((target: AddTarget) => {
    addTarget.current = target;
    setAddOpen(true);
  }, []);

  const { add, replace, makeMain, remove } = grid;

  const onPhotoAction = useCallback(
    (action: PhotoSheetAction, photo: PhotoRecord) => {
      if (action === 'replace') openAdd({ kind: 'replace', photoId: photo.id });
      else if (action === 'makeMain') void makeMain(photo.id);
      else void remove(photo.id);
    },
    [makeMain, openAdd, remove],
  );

  const onSourcePicked = useCallback(
    (source: PhotoSource) => {
      const target = addTarget.current;
      if (target.kind === 'replace') void replace(target.photoId, source);
      else void add(source);
    },
    [add, replace],
  );

  const gridBody = () => {
    if (grid.isLoading) {
      return (
        <View style={{ height: 160, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      );
    }
    if (grid.loadFailed) {
      return (
        <View style={{ gap: space.sm, alignItems: 'flex-start' }}>
          <Text variant="body" color="textSecondary" accessibilityRole="alert">
            {t('editProfile.photos.loadFailed')}
          </Text>
          <Button label={t('editProfile.tryAgain')} variant="secondary" size="sm" onPress={() => void grid.reload()} />
        </View>
      );
    }
    return (
      <PhotoGrid
        photos={grid.photos}
        busyId={grid.busyId}
        uploading={grid.uploading}
        layoutVersion={grid.layoutVersion}
        onDrop={(keys) => void grid.drop(keys)}
        onOpenPhoto={(photo, index) => setPhotoSheet({ photo, index })}
        onAddPhoto={() => openAdd({ kind: 'add' })}
        onMove={(id, delta) => void grid.move(id, delta)}
        onMakeMain={(id) => void makeMain(id)}
        onRemove={(id) => void remove(id)}
      />
    );
  };

  return (
    <View>
      {hideHeader ? null : (
        <>
          <Text variant="headline" accessibilityRole="header">
            {t('editProfile.photos.header', { count: grid.photos.length, max: MAX_PHOTOS })}
          </Text>
          <Text variant="callout" color="textSecondary" style={{ marginTop: space.xxs, marginBottom: space.sm }}>
            {t('editProfile.photos.tip')}
          </Text>
        </>
      )}

      {gridBody()}

      <PhotoActionSheet target={photoSheet} onClose={() => setPhotoSheet(null)} onAction={onPhotoAction} />
      <AddPhotoSheet visible={addOpen} onClose={() => setAddOpen(false)} onPick={onSourcePicked} />
    </View>
  );
}
