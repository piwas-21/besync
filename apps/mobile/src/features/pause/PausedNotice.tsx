import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Text, screenGutter, useTheme, useToast } from '../../design';
import { useProfilePause } from '../../hooks/useProfilePause';
import { t } from '../../i18n';

interface Props {
  /** Distance from the top of the screen (the safe-area inset plus the banner gap). */
  top: number;
  /** The notice is finished: resumed, or dismissed. */
  onDone: () => void;
}

/**
 * Shown after a like or a Sync Signal was refused with 409 PROFILE_PAUSED. The person stays on the
 * same card; Resume turns the profile pause off (the free pause, not the Premium freeze).
 */
export function PausedNotice({ top, onDone }: Props) {
  const { space } = useTheme();
  const toast = useToast();
  const { setPaused } = useProfilePause();
  const [busy, setBusy] = useState(false);

  const resume = async () => {
    if (busy) return;
    setBusy(true);
    const resumed = await setPaused(false);
    setBusy(false);
    if (resumed) {
      toast.show({ message: t('pause.notice.resumed'), tone: 'success' });
      onDone();
    } else {
      toast.show({ message: t('pause.failed'), tone: 'error' });
    }
  };

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top, left: screenGutter, right: screenGutter }}>
      <Card padding="md" testID="paused-notice">
        <Text variant="callout" accessibilityLiveRegion="polite" accessibilityRole="alert">
          {t('pause.notice.text')}
        </Text>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: space.xs }}>
          <Button label={t('pause.notice.dismiss')} variant="quiet" size="sm" disabled={busy} onPress={onDone} />
          <Button label={t('pause.notice.resume')} size="sm" loading={busy} onPress={() => void resume()} />
        </View>
      </Card>
    </View>
  );
}
