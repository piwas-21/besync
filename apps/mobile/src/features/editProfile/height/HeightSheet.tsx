import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import type { Profile, UpdateProfileData } from '../../../api';
import { Button, SegmentedControl, Sheet, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { readApiMessages } from '../../profileDetails/edit/apiMessages';
import { useProfileOptions } from '../../profileDetails/useProfileOptions';
import { defaultHeightUnit, type HeightUnit } from '../../discover/filters/heightUnits';
import { buildFieldPatch } from '../fields/detailFields';
import { useDiscardGuard } from '../fields/useDiscardGuard';
import { useFieldDraft } from '../fields/useFieldDraft';
import { useSaveFeedback } from '../fields/useSaveFeedback';
import { DealbreakerHelper } from '../fields/DealbreakerHelper';
import { VisibilityToggle } from '../fields/VisibilityToggle';
import { buildHeightScale } from './heightScale';
import { HeightWheel } from './HeightWheel';

/** What the wheel shows first for a person who has not set a height. */
export const DEFAULT_HEIGHT_CM = 170;

interface Props {
  visible: boolean;
  profile: Profile;
  save: (patch: UpdateProfileData) => Promise<void>;
  saveOptimistic: (patch: UpdateProfileData) => Promise<boolean>;
  onClose: () => void;
}

/**
 * Height in a sheet: a snapping wheel with a cm / ft-in switch (the device's measurement system
 * decides which one it opens in), a Save button and the "Show on profile" switch. The height is
 * always saved in whole centimetres.
 */
export function HeightSheet({ visible, profile, save, saveOptimistic, onClose }: Readonly<Props>) {
  const { space } = useTheme();
  const { limits } = useProfileOptions();
  const feedback = useSaveFeedback();
  const range = limits.heightCm;
  const [unit, setUnit] = useState<HeightUnit>(defaultHeightUnit);
  const saved = profile.heightCm ?? null;
  const stops = useMemo(() => buildHeightScale(unit, range.min, range.max), [unit, range.min, range.max]);

  const onSave = useCallback(
    async (text: string) => {
      const patch = buildFieldPatch(profile, 'heightCm', text, range);
      if (patch && Object.keys(patch).length > 0) await save(patch);
    },
    [profile, range, save],
  );

  const draft = useFieldDraft({
    // The draft is measured against the saved text; an unset height always counts as changed, so the
    // first pick (even the one the wheel starts on) can be saved.
    initial: saved === null ? '' : String(saved),
    readError: readApiMessages,
    save: onSave,
    onSaved: () => {
      onClose();
      feedback.saved();
    },
  });
  const { requestClose } = useDiscardGuard(draft.dirty && saved !== null, onClose);
  const { reset } = draft;

  useEffect(() => {
    if (visible) reset(String(saved ?? DEFAULT_HEIGHT_CM));
    // Only a fresh opening resets the draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const cm = Number(draft.value) || DEFAULT_HEIGHT_CM;

  const clear = useCallback(() => {
    onClose();
    const patch = buildFieldPatch(profile, 'heightCm', '', range);
    if (patch && Object.keys(patch).length > 0) void feedback.run(() => saveOptimistic(patch));
  }, [feedback, onClose, profile, range, saveOptimistic]);

  return (
    <Sheet visible={visible} onClose={requestClose} title={t('editProfile.row.height')} closeLabel={t('common.close')}>
      <View style={{ gap: space.md }}>
        <SegmentedControl
          testID="height-units"
          size="sm"
          accessibilityLabel={t('editorV3.height.units')}
          segments={[
            { id: 'cm', label: t('editorV3.height.unitCm'), testID: 'height-unit-cm' },
            { id: 'ft', label: t('editorV3.height.unitFt'), testID: 'height-unit-ft' },
          ]}
          value={unit}
          onChange={(next) => setUnit(next as HeightUnit)}
        />
        <HeightWheel stops={stops} unit={unit} valueCm={cm} onChange={(next) => draft.setValue(String(next))} />
        {draft.error ? (
          <Text variant="body" color="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
            {draft.error}
          </Text>
        ) : null}
        <Button
          label={draft.failed ? t('editProfile.tryAgain') : t('editProfile.saveField')}
          loading={draft.saving}
          disabled={!draft.dirty}
          onPress={() => void draft.submit()}
        />
        {saved !== null ? (
          <View style={{ alignItems: 'flex-start' }}>
            <Button
              label={t('detailsEdit.clear')}
              accessibilityLabel={t('detailsEdit.clear.a11y', { field: t('editProfile.row.height') })}
              variant="quiet"
              size="sm"
              onPress={clear}
            />
          </View>
        ) : null}
      </View>
      <VisibilityToggle
        field="heightCm"
        label={t('editProfile.row.height')}
        profile={profile}
        saveOptimistic={saveOptimistic}
      />
      <DealbreakerHelper field="heightCm" />
    </Sheet>
  );
}
