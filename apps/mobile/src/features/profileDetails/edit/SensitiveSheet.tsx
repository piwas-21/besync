// design: tokens-only
import React from 'react';
import { Switch, View } from 'react-native';
import { Button, Sheet, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { fieldLabel, optionLabel } from '../labels';
import { PREFER_NOT_TO_SAY, type ProfileOptions, type SensitiveField } from '../types';
import { ChipGroup } from './ChoiceField';
import { canBeVisible, type SensitiveAction, type SensitiveState } from './sensitiveConsent';

interface Props {
  state: SensitiveState;
  values: ProfileOptions['enums'][SensitiveField];
  busy: boolean;
  error: string | null;
  dispatch: (action: SensitiveAction) => void;
}

/** One sheet for the three steps: pick a value and visibility, the consent step, the removal confirm. */
export function SensitiveSheet({ state, values, busy, error, dispatch }: Props) {
  const { space } = useTheme();
  const title = fieldLabel(state.field);
  const heading =
    state.step === 'consent'
      ? t('detailsEdit.consent.title')
      : state.step === 'removeConfirm'
        ? t('detailsEdit.removeConfirm.title', { field: title })
        : t('detailsEdit.sensitive.pick.title', { field: title });
  return (
    <Sheet
      visible={state.step !== 'closed'}
      onClose={() => dispatch({ type: 'cancel' })}
      title={heading}
      closeLabel={t('detailsEdit.close')}
    >
      {state.step === 'edit' ? <PickStep state={state} values={values} dispatch={dispatch} /> : null}
      {state.step === 'consent' ? <ConsentStep state={state} busy={busy} dispatch={dispatch} /> : null}
      {state.step === 'removeConfirm' ? <RemoveStep busy={busy} dispatch={dispatch} /> : null}
      {error ? (
        <Text variant="body" color="danger" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ marginTop: space.md }}>
          {error}
        </Text>
      ) : null}
    </Sheet>
  );
}

type StepProps = { state: SensitiveState; dispatch: (action: SensitiveAction) => void };

function PickStep({ state, values, dispatch }: StepProps & { values: readonly string[] }) {
  const { colors, space } = useTheme();
  const neverShown = state.value === PREFER_NOT_TO_SAY;
  return (
    <View style={{ gap: space.md }}>
      <Text variant="body" color="textSecondary">
        {t('detailsEdit.sensitive.pick.hint')}
      </Text>
      <ChipGroup
        field={state.field}
        values={values}
        selected={state.value}
        onSelect={(value) => dispatch({ type: 'pick', value })}
      />
      {neverShown ? (
        <Text variant="callout" color="textSecondary">
          {t('detailsEdit.sensitive.neverShown')}
        </Text>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 44 }}>
          <View style={{ flex: 1 }}>
            <Text variant="body">{t('detailsEdit.sensitive.visible.label')}</Text>
            <Text variant="caption" color="textSecondary">
              {t('detailsEdit.sensitive.visible.hint')}
            </Text>
          </View>
          <Switch
            accessibilityRole="switch"
            accessibilityLabel={t('detailsEdit.sensitive.visible.label')}
            accessibilityState={{ checked: state.visible, disabled: !canBeVisible(state.value) }}
            disabled={!canBeVisible(state.value)}
            value={state.visible}
            trackColor={{ true: colors.primary, false: colors.borderStrong }}
            onValueChange={(visible) => dispatch({ type: 'setVisible', visible })}
          />
        </View>
      )}
      <Button
        label={t('detailsEdit.sensitive.continue')}
        disabled={state.value === null}
        onPress={() => dispatch({ type: 'continue' })}
      />
      <Button label={t('detailsEdit.sensitive.cancel')} variant="quiet" onPress={() => dispatch({ type: 'cancel' })} />
    </View>
  );
}

function ConsentStep({ state, busy, dispatch }: StepProps & { busy: boolean }) {
  const { space } = useTheme();
  const field = fieldLabel(state.field);
  const value = state.value === null ? '' : optionLabel(state.field, state.value);
  const shown = state.visible && canBeVisible(state.value);
  const points = ['optional', 'hidden', 'remove'] as const;
  return (
    <View style={{ gap: space.md }}>
      <Text variant="body">{t('detailsEdit.consent.lead')}</Text>
      {points.map((point) => (
        <Text key={point} variant="body" color="textSecondary">
          {`• ${t(`detailsEdit.consent.point.${point}` as const)}`}
        </Text>
      ))}
      <Text variant="headline">{t('detailsEdit.consent.summary', { field, value })}</Text>
      <Text variant="body" color="textSecondary">
        {shown ? t('detailsEdit.consent.shown') : t('detailsEdit.consent.notShown')}
      </Text>
      <Button label={t('detailsEdit.consent.agree')} loading={busy} haptic="commit" onPress={() => dispatch({ type: 'agree' })} />
      <Button label={t('detailsEdit.consent.back')} variant="quiet" disabled={busy} onPress={() => dispatch({ type: 'back' })} />
    </View>
  );
}

function RemoveStep({ busy, dispatch }: { busy: boolean; dispatch: (action: SensitiveAction) => void }) {
  const { space } = useTheme();
  return (
    <View style={{ gap: space.md }}>
      <Text variant="body" color="textSecondary">
        {t('detailsEdit.removeConfirm.body')}
      </Text>
      <Button
        label={t('detailsEdit.removeConfirm.confirm')}
        variant="danger"
        loading={busy}
        onPress={() => dispatch({ type: 'confirmRemove' })}
      />
      <Button label={t('detailsEdit.removeConfirm.cancel')} variant="quiet" disabled={busy} onPress={() => dispatch({ type: 'cancel' })} />
    </View>
  );
}
