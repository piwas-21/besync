import React, { useState } from 'react';
import { ActivityIndicator, Switch, View } from 'react-native';
import { Button, Text, useTheme, useToast } from '../../design';
import { useProfilePause } from '../../hooks/useProfilePause';
import { t } from '../../i18n';

/**
 * "Hide me from new people" (T-076): the free profile pause. It is a different thing from the
 * Premium pass freeze and never touches it: this only calls the profile pause API.
 * While the server has not answered, the switch is not drawn (an unknown state must not look "off").
 */
function PauseToggleRow({ onRetry }: { onRetry: () => void }) {
  const { colors, space } = useTheme();
  const toast = useToast();
  const { paused, known, loading, setPaused } = useProfilePause();

  const change = async (next: boolean) => {
    const saved = await setPaused(next);
    if (!saved) toast.show({ message: t('pause.failed'), tone: 'error' });
  };

  return (
    <View testID="pause-toggle">
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, paddingRight: space.md }}>
          <Text variant="headline">{t('pause.title')}</Text>
          {known ? (
            <Text variant="callout" color="textSecondary" style={{ marginTop: space.xxs }}>
              {paused ? t('pause.state.on') : t('pause.state.off')}
            </Text>
          ) : null}
        </View>
        {known ? (
          <Switch
            testID="pause-switch"
            accessibilityRole="switch"
            accessibilityLabel={t('pause.title')}
            accessibilityState={{ checked: paused === true }}
            value={paused === true}
            onValueChange={(next) => void change(next)}
            trackColor={{ false: colors.borderStrong, true: colors.primary }}
            thumbColor={colors.onPrimary}
          />
        ) : loading ? (
          <ActivityIndicator
            testID="pause-loading"
            color={colors.textSecondary}
            accessibilityLabel={t('pause.checkingLabel')}
          />
        ) : null}
      </View>
      <Text variant="callout" color="textSecondary" style={{ marginTop: space.xs }}>
        {t('pause.body')}
      </Text>
      {!known && !loading ? (
        <View style={{ marginTop: space.xs, alignItems: 'flex-start' }}>
          <Text variant="callout" color="danger" accessibilityLiveRegion="polite">
            {t('pause.unknown')}
          </Text>
          <Button label={t('pause.retry')} variant="quiet" size="sm" onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

/** The shared switch row for Settings and Today-done. */
export function PauseToggle() {
  // The hook has no refetch, so a retry remounts the row (and the hook with it).
  const [attempt, setAttempt] = useState(0);
  return <PauseToggleRow key={attempt} onRetry={() => setAttempt((n) => n + 1)} />;
}
