// design: tokens-only
/**
 * Photo step: "Which photos show the real you?" At least three photos are needed to continue. It is
 * the profile editor's photo grid (drag to reorder, "Main" on the first slot, tap for replace / make
 * main / remove). The profile is created from the first answers just before the first upload.
 */

import React, { useCallback, useRef, useState } from 'react';
import { StepProps } from './types';
import { StepActions, StepLayout } from './StepLayout';
import { Text, useTheme, useToast } from '../../../design';
import { t, tp } from '../../../i18n';
import { PhotosSection } from '../../../features/photos/grid/PhotosSection';
import { MIN_PHOTOS, isStepComplete } from '../../../features/onboarding/model';
import { ensureProfile } from '../../../features/onboarding/syncProfile';

export const PhotoStep: React.FC<StepProps> = ({ draft, patch, onNext }) => {
  const { space } = useTheme();
  const toast = useToast();
  const [syncing, setSyncing] = useState(false);
  const commitRef = useRef<(() => Promise<void>) | null>(null);
  const prepare = useCallback(() => ensureProfile(draft), [draft]);
  const onCountChange = useCallback((photoCount: number) => patch({ photoCount }), [patch]);
  const missing = Math.max(0, MIN_PHOTOS - draft.photoCount);

  const handleContinue = async () => {
    if (!isStepComplete('photos', draft)) return;
    setSyncing(true);
    try {
      // A removal still in its Undo window is sent now, so the server holds what the grid shows.
      await commitRef.current?.();
      // Covers answers edited after going back: the server profile matches the latest ones.
      await ensureProfile(draft);
      onNext();
    } catch {
      toast.show({ message: t('onboarding.photo.saveFailed'), tone: 'error' });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <StepLayout
      icon="camera"
      title={t('onboarding.photo.title')}
      hint={t('onboarding.photo.hint', { min: MIN_PHOTOS })}
      actions={
        <StepActions
          onContinue={() => void handleContinue()}
          continueDisabled={missing > 0}
          loading={syncing}
        />
      }
    >
      <PhotosSection hideHeader prepare={prepare} onCountChange={onCountChange} commitRef={commitRef} />
      <Text
        variant="callout"
        color={missing > 0 ? 'textSecondary' : 'text'}
        accessibilityLiveRegion="polite"
        style={{ marginTop: space.md }}
      >
        {missing > 0 ? tp('onboarding.photo.remaining', missing) : t('onboarding.photo.tip')}
      </Text>
    </StepLayout>
  );
};
