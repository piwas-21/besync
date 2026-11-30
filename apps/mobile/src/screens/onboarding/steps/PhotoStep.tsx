// design: tokens-only
/**
 * Photo Step: "Add a photo". At least one uploaded photo is required to continue.
 * Photos upload immediately via the presigned R2 flow (max 6).
 */

import React, { useCallback, useState } from 'react';
import { StepProps } from './types';
import { StepActions, StepLayout } from './StepLayout';
import { Text, useTheme, useToast } from '../../../design';
import { t } from '../../../i18n';
import { profileApi } from '../../../api/profile';
import { usePhotoManager } from '../../../hooks/usePhotoManager';
import { PhotoManager } from '../../../components/PhotoManager';
import { type OnboardingData } from '../OnboardingFlow';
import { type DatingMode } from '../../../constants/intentionBadge';
import { buildOnboardingPatch } from '../../../features/profileDetails/edit/onboardingDetails';

/**
 * Photos are attached to a profile. Create the profile from the current onboarding data,
 * or update the existing one so server state always matches the latest answers
 * (the user may have gone back and edited earlier steps).
 */
const syncProfile = async (data: OnboardingData): Promise<void> => {
  const fields = {
    displayName: data.displayName,
    dateOfBirth: data.dateOfBirth,
    ...(data.gender && { gender: data.gender }),
    ...(data.bio && { bio: data.bio }),
    ...(data.datingMode && { datingMode: data.datingMode as DatingMode }),
  };
  try {
    await profileApi.getMyProfile();
  } catch (error: unknown) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    if (status !== 404) throw error;
    await profileApi.createProfile(fields);
    return;
  }
  await profileApi.updateProfile(fields);
};

/** Details PATCHes run one after another, so a slow earlier one never lands after a newer one. */
let detailsQueue: Promise<void> = Promise.resolve();

/** Starts a fresh queue. Tests only (a test may leave a request that never answers). */
export function resetDetailsQueueForTests(): void {
  detailsQueue = Promise.resolve();
}

/**
 * The create endpoint takes no details, so they follow as a PATCH on Continue (not on every photo
 * upload). Queued and not awaited: a slow or failed request never holds or blocks onboarding.
 * Returns whether a PATCH was queued.
 */
const sendDetails = (data: OnboardingData): boolean => {
  const patch = buildOnboardingPatch(data, data.detailsSent);
  if (!patch) return false;
  detailsQueue = detailsQueue.then(async () => {
    try {
      await profileApi.updateProfile(patch);
    } catch {
      // The details can be added later under "Your details".
    }
  });
  return true;
};

export const PhotoStep: React.FC<StepProps> = ({ data, onNext, onBack }) => {
  const { space } = useTheme();
  const toast = useToast();
  const [isSyncing, setIsSyncing] = useState(false);
  const prepare = useCallback(() => syncProfile(data), [data]);
  const manager = usePhotoManager({ prepare });
  const { photos, isBusy } = manager;
  const hasPhoto = photos.length > 0;

  const handleContinue = async () => {
    if (!hasPhoto) return;
    setIsSyncing(true);
    try {
      // Push the final onboarding answers (covers edits made after going back).
      await syncProfile(data);
      const sent = sendDetails(data);
      onNext({ photoUri: photos[0].url, detailsSent: data.detailsSent || sent });
    } catch {
      toast.show({ message: t('onboarding.photo.saveFailed'), tone: 'error' });
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <StepLayout
      icon="camera"
      title={t('onboarding.photo.title')}
      hint={t('onboarding.photo.hint')}
      actions={
        <StepActions
          onContinue={() => void handleContinue()}
          continueDisabled={!hasPhoto || isBusy}
          loading={isSyncing}
          onBack={onBack}
          backDisabled={isBusy}
        />
      }
    >
      <PhotoManager manager={manager} />
      <Text variant="caption" color="textSecondary" style={{ textAlign: 'center', marginTop: space.md }}>
        {t('onboarding.photo.tip')}
      </Text>
    </StepLayout>
  );
};
