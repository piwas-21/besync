import { useCallback, useEffect, useMemo, useState } from 'react';
import { profileApi } from '../../../api/profile';
import { t } from '../../../i18n';
import { useProfileOptions } from '../useProfileOptions';
import { readApiMessages } from './apiMessages';
import {
  buildDetailsPatch,
  countDetailsChanges,
  clampCodePoints,
  EMPTY_DETAILS_FORM,
  formFromProfile,
  toggleWithLimit,
  type DetailsForm,
} from './detailsForm';

type Status = 'loading' | 'ready' | 'failed';
type ListKey = 'languages' | 'interests' | 'lookingFor';

/** Load, edit and save (only the changed keys) of the non-sensitive details. */
export function useDetailsForm(onSaved: () => void) {
  const options = useProfileOptions();
  const [status, setStatus] = useState<Status>('loading');
  const [initial, setInitial] = useState<DetailsForm>(EMPTY_DETAILS_FORM);
  const [form, setForm] = useState<DetailsForm>(EMPTY_DETAILS_FORM);
  const [heightError, setHeightError] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const loaded = formFromProfile(await profileApi.getMyProfile());
      setInitial(loaded);
      setForm(loaded);
      setStatus('ready');
    } catch {
      setStatus('failed');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setField = useCallback(<K extends keyof DetailsForm>(field: K, value: DetailsForm[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (field === 'heightCm') setHeightError(false);
  }, []);

  const setText = useCallback(
    (field: 'jobTitle' | 'homeCity', value: string, max: number) => setField(field, clampCodePoints(value, max)),
    [setField],
  );

  const toggle = useCallback(
    (field: ListKey, key: string) => {
      const max = options.limits[field];
      setForm((prev) => ({ ...prev, [field]: toggleWithLimit(prev[field], key, max) }));
    },
    [options.limits],
  );

  const changeCount = useMemo(
    () => countDetailsChanges(initial, form, options.limits.heightCm),
    [initial, form, options.limits.heightCm],
  );

  const save = useCallback(async () => {
    if (saving) return;
    const result = buildDetailsPatch(initial, form, options.limits.heightCm);
    if (!result.ok) {
      setHeightError(true);
      return;
    }
    if (Object.keys(result.patch).length === 0) {
      onSaved();
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await profileApi.updateProfile(result.patch);
      onSaved();
    } catch (error: unknown) {
      setSaveError(readApiMessages(error) ?? t('detailsEdit.saveFailed'));
    } finally {
      setSaving(false);
    }
  }, [initial, form, options.limits.heightCm, onSaved, saving]);

  return { options, status, form, changeCount, heightError, saveError, saving, setField, setText, toggle, save, reload: load };
}
