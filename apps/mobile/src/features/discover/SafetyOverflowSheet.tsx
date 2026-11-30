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
  /** Opened from the "Report {name}" text at the end of the profile: the report form comes straight up. */
  reportFirst?: boolean;
}

/** Report and Block for the person on screen. Both keep the safety events the rest of the app listens to. */
export function SafetyOverflowSheet({ visible, onClose, userId, userName, onDone, reportFirst = false }: Props) {
  const { space } = useTheme();
  const [reportOpen, setReportOpen] = useState(false);
  const { confirmBlock } = useBlockUser();

  const finish = () => {
    onClose();
    onDone?.();
  };

  // Report first (the text at the end of the profile): only the report form is presented, as its
  // own modal, so a menu sheet and a form are never two modals animating at once (iOS drops one).
  const reportModal = (
    <ReportModal
      visible={reportFirst ? visible : reportOpen}
      onClose={() => (reportFirst ? onClose() : setReportOpen(false))}
      onReported={() => {
        setReportOpen(false);
        emitUserBlocked(userId);
        finish();
      }}
      targetUserId={userId}
      targetUserName={userName}
    />
  );

  return (
    <>
    <Sheet visible={visible && !reportFirst} onClose={onClose} title={userName} testID="safety-overflow-sheet">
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
      {/* From the menu the form opens from inside the sheet so the two modals stack. */}
      {!reportFirst ? reportModal : null}
    </Sheet>
    {reportFirst ? reportModal : null}
    </>
  );
}
