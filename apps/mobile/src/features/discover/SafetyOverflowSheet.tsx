import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Sheet, Text, useTheme } from '../../design';
import { ReportModal } from '../../components/ReportModal';
import { t } from '../../i18n';
import { emitUserBlocked } from '../../services/safetyEvents';
import { useBlockUser } from '../safety/useBlockUser';

interface Props {
  visible: boolean;
  onClose: () => void;
  userId: string;
  userName: string;
  /** Called after the person was reported or blocked (both end the story for this person). */
  onDone?: () => void;
}

/** Report and Block for the person on screen. Both keep the safety events the rest of the app listens to. */
export function SafetyOverflowSheet({ visible, onClose, userId, userName, onDone }: Props) {
  const { space } = useTheme();
  const [reportOpen, setReportOpen] = useState(false);
  const { confirmBlock } = useBlockUser();

  const finish = () => {
    onClose();
    onDone?.();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={userName} testID="safety-overflow-sheet">
      <Text variant="callout" color="textSecondary">
        {t('safety.sheet.intro')}
      </Text>
      <View style={{ marginTop: space.lg }}>
        <Button
          label={t('safety.sheet.report')}
          variant="secondary"
          accessibilityLabel={t('safety.sheet.reportLabel', { name: userName })}
          onPress={() => setReportOpen(true)}
        />
      </View>
      <View style={{ marginTop: space.sm }}>
        <Button
          label={t('safety.sheet.block')}
          variant="danger"
          accessibilityLabel={t('safety.sheet.blockLabel', { name: userName })}
          // A failed block closes the sheet too: the toast would sit behind this modal otherwise.
          onPress={() => confirmBlock(userId, userName, finish, onClose)}
        />
      </View>
      {/* Opened from inside the sheet so the two modals stack instead of fighting over the screen. */}
      <ReportModal
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
        onReported={() => {
          setReportOpen(false);
          emitUserBlocked(userId);
          finish();
        }}
        targetUserId={userId}
        targetUserName={userName}
      />
    </Sheet>
  );
}
