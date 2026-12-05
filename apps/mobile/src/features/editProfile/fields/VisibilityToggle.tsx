import React, { useCallback, useRef } from 'react';
import { View } from 'react-native';
import type { Profile, UpdateProfileData } from '../../../api';
import { Switch, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { isFieldHidden, withFieldVisibility } from '../../profileDetails/visibility';
import { useSaveFeedback } from './useSaveFeedback';

interface Props {
  /** The detail key (`heightCm`, `smoking`, ...). */
  field: string;
  /** The visible name of the field, read out with the switch. */
  label: string;
  profile: Pick<Profile, 'hiddenFields'>;
  saveOptimistic: (patch: UpdateProfileData) => Promise<boolean>;
}

/**
 * "Show on profile" for one fact row, at the bottom of its sheet. It saves at once (the list of
 * hidden keys is one field of its own), shows the change straight away and rolls back with a retry
 * toast when the server refuses.
 */
export function VisibilityToggle({ field, label, profile, saveOptimistic }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  const feedback = useSaveFeedback();
  const visible = !isFieldHidden(profile, field);
  // A retry rebuilds the patch from the newest profile, so it cannot undo a later change.
  const latest = useRef(profile);
  latest.current = profile;

  const change = useCallback(
    (next: boolean) => {
      void feedback.run(() =>
        saveOptimistic({ hiddenFields: withFieldVisibility(latest.current, field, next) }),
      );
    },
    [feedback, field, saveOptimistic],
  );

  return (
    <View
      testID={`visibility-${field}`}
      style={{
        marginTop: space.lg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        padding: space.md,
        borderRadius: radius.md,
        backgroundColor: colors.surfaceMuted,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text variant="headline">{t('editorV3.visibility.label')}</Text>
        <Text variant="caption" color="textSecondary">
          {visible ? t('editorV3.visibility.on') : t('editorV3.visibility.off')}
        </Text>
      </View>
      <Switch
        testID={`visibility-switch-${field}`}
        value={visible}
        onValueChange={change}
        accessibilityRole="switch"
        accessibilityLabel={t('editorV3.visibility.a11y', { field: label })}
      />
    </View>
  );
}
