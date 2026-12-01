import React, { useCallback, useRef, useState } from 'react';
import type { Profile, UpdateProfileData } from '../../../api';
import { t } from '../../../i18n';
import { DETAIL_SPECS, formatDetailValue, type DetailField } from '../fields/detailFields';
import { DetailSheet } from '../fields/DetailSheet';
import { isFieldHidden } from '../../profileDetails/visibility';
import { FieldRow } from './FieldRow';

interface Options {
  profile: Profile;
  save: (patch: UpdateProfileData) => Promise<void>;
  saveOptimistic: (patch: UpdateProfileData) => Promise<boolean>;
  /** The details rows of this card, in order. */
  fields: readonly DetailField[];
}

/**
 * The rows for some details fields, and the one sheet they open. Put `rows` inside a SettingsGroup
 * and render `sheet` next to it. Every row saves only its own key.
 */
export function useDetailRows({ profile, save, saveOptimistic, fields }: Options) {
  const [editing, setEditing] = useState<DetailField | null>(null);
  // The sheet keeps showing the last field while it slides out.
  const lastField = useRef<DetailField>(fields[0]);
  if (editing) lastField.current = editing;
  const close = useCallback(() => setEditing(null), []);

  const rows = fields.map((field) => (
    <FieldRow
      key={field}
      testID={`row-${field}`}
      anchor={DETAIL_SPECS[field].anchor}
      label={t(DETAIL_SPECS[field].label)}
      icon={DETAIL_SPECS[field].icon}
      value={formatDetailValue(field, profile)}
      hidden={isFieldHidden(profile, field)}
      onPress={() => setEditing(field)}
    />
  ));

  const sheet = (
    <DetailSheet
      key={lastField.current}
      field={lastField.current}
      visible={editing !== null}
      profile={profile}
      save={save}
      saveOptimistic={saveOptimistic}
      onClose={close}
    />
  );
  return { rows, sheet };
}
