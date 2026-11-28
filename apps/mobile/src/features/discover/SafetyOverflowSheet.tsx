import React, { useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Sheet, Text, useTheme } from '../../design';
import { ReportModal } from '../../components/ReportModal';
import { safetyApi, getSafetyErrorMessage } from '../../api/safety';
import { emitUserBlocked } from '../../services/safetyEvents';
import { track } from '../../services/analytics';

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
  const blockInFlight = useRef(false);

  const confirmBlock = () => {
    if (blockInFlight.current) return;
    Alert.alert(
      'Block User',
      `Block ${userName}? They won't be able to see your profile or contact you. You can unblock them in Settings.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            if (blockInFlight.current) return;
            blockInFlight.current = true;
            try {
              await safetyApi.blockUser(userId);
              track('block_submitted');
              emitUserBlocked(userId);
              onClose();
              onDone?.();
            } catch (err) {
              Alert.alert('Error', getSafetyErrorMessage(err, 'Failed to block user. Please try again.'));
            } finally {
              blockInFlight.current = false;
            }
          },
        },
      ],
    );
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={userName} testID="safety-overflow-sheet">
      <Text variant="callout" color="textSecondary">
        Report sends this profile to our moderators. Block stops them from seeing your profile or contacting you.
      </Text>
      <View style={{ marginTop: space.lg }}>
        <Button label="Report" variant="secondary" accessibilityLabel={`Report ${userName}`} onPress={() => setReportOpen(true)} />
      </View>
      <View style={{ marginTop: space.sm }}>
        <Button label="Block" variant="danger" accessibilityLabel={`Block ${userName}`} onPress={confirmBlock} />
      </View>
      {/* Opened from inside the sheet so the two modals stack instead of fighting over the screen. */}
      <ReportModal
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
        onReported={() => {
          setReportOpen(false);
          emitUserBlocked(userId);
          onClose();
          onDone?.();
        }}
        targetUserId={userId}
        targetUserName={userName}
      />
    </Sheet>
  );
}
