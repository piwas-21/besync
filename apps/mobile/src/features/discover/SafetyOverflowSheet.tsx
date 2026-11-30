import React, { useEffect, useState } from 'react';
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
  /** Opened from the "Report {name}" text at the end of the profile: the report form comes straight up. */
  reportFirst?: boolean;
}

/** Report and Block for the person on screen. Both keep the safety events the rest of the app listens to. */
export function SafetyOverflowSheet({ visible, onClose, userId, userName, onDone, reportFirst = false }: Props) {
  const { space } = useTheme();
  const [reportOpen, setReportOpen] = useState(false);
  const { confirmBlock } = useBlockUser();

  useEffect(() => {
    if (visible && reportFirst) setReportOpen(true);
  }, [visible, reportFirst]);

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
      {/* Quiet on purpose: Block never competes with Report, and it confirms before it does anything. */}
      <View style={{ marginTop: space.xs, alignItems: 'center' }}>
        <Button
          label={t('safety.sheet.block')}
          variant="quiet"
          accessibilityLabel={t('safety.sheet.blockLabel', { name: userName })}
          onPress={() => confirmBlock(userId, userName, finish)}
        />
      </View>
      {/* Opened from inside the sheet so the two modals stack instead of fighting over the screen. */}
      <ReportModal
        visible={reportOpen}
        onClose={() => {
          setReportOpen(false);
          // The form was the only thing asked for: do not leave the menu behind it.
          if (reportFirst) onClose();
        }}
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
