// design: tokens-only
import React from 'react';
import { View } from 'react-native';
import { Button, Card, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { fieldLabel, optionLabel } from '../labels';
import { PREFER_NOT_TO_SAY, type ProfileOptions, type SensitiveField } from '../types';
import { SensitiveSheet } from './SensitiveSheet';
import { useSensitiveField, type StoredSensitive } from './useSensitiveField';

interface Props {
  field: SensitiveField;
  values: ProfileOptions['enums'][SensitiveField];
  initial: StoredSensitive;
}

/** What is stored for religion or politics, and the buttons to add, change or remove it. */
export function SensitiveFieldCard({ field, values, initial }: Readonly<Props>) {
  const { space } = useTheme();
  const { stored, unknown, state, busy, error, dispatch } = useSensitiveField(field, initial);
  const title = fieldLabel(field);
  const hasValue = stored.value !== null;
  // When the saved state is unknown, Remove stays available: DELETE is idempotent, and withdrawing
  // art. 9 consent must never depend on a successful read.
  const canRemove = hasValue || unknown;
  return (
    <Card style={{ marginBottom: space.md }}>
      <Text variant="headline" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="body" color="textSecondary" accessibilityLiveRegion="polite" style={{ marginTop: space.xxs }}>
        {unknown ? t('detailsEdit.sensitive.stateUnknown') : describe(field, stored)}
      </Text>
      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
        <Button
          label={hasValue ? t('detailsEdit.sensitive.change') : t('detailsEdit.sensitive.add')}
          accessibilityLabel={t(hasValue ? 'detailsEdit.sensitive.change.a11y' : 'detailsEdit.sensitive.add.a11y', { field: title })}
          variant="secondary"
          size="sm"
          onPress={() => dispatch({ type: 'open', current: stored })}
        />
        {canRemove ? (
          <Button
            label={t('detailsEdit.sensitive.remove')}
            accessibilityLabel={t('detailsEdit.sensitive.remove.a11y', { field: title })}
            variant="quiet"
            size="sm"
            onPress={() => dispatch({ type: 'askRemove' })}
          />
        ) : null}
      </View>
      <SensitiveSheet state={state} values={values} busy={busy} error={error} dispatch={dispatch} />
    </Card>
  );
}

function describe(field: SensitiveField, stored: StoredSensitive): string {
  if (stored.value === null) return t('detailsEdit.sensitive.notSet');
  const value = optionLabel(field, stored.value);
  if (stored.value === PREFER_NOT_TO_SAY) return t('detailsEdit.sensitive.stateNeverShown', { value });
  return t(stored.visible ? 'detailsEdit.sensitive.stateVisible' : 'detailsEdit.sensitive.stateHidden', { value });
}
