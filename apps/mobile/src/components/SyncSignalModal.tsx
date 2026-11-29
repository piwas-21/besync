// design: tokens-only
/**
 * Sync Signal Modal
 *
 * Lets the user send a Sync Signal (an intentional "super like" with a short
 * message). Validation and error copy come from pure helpers in utils/syncSignal.
 * Calm by design: no urgency, no streaks, no countdowns.
 */

import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Sheet, Text, useTheme } from '../design';
import { NoteInput } from '../features/discover/NoteInput';
import { syncSignalApi, RemainingSyncSignals } from '../api/syncSignal';
import { isProfilePaused, isYourTurnLimit } from '../api/apiError';
import { t } from '../i18n';
import {
  validateSignalMessage,
  mapSyncSignalError,
  SyncSignalErrorInfo,
  MAX_SIGNAL_MESSAGE_LENGTH,
  MIN_SIGNAL_MESSAGE_LENGTH,
} from '../utils/syncSignal';

interface SyncSignalModalProps {
  visible: boolean;
  onClose: () => void;
  targetUserId: string;
  targetUserName?: string;
  /** Called after the signal was accepted. */
  onSent: () => void;
  /** Called when the server says the profile is gone (404); the caller removes it from the deck. */
  onProfileUnavailable: () => void;
  onOpenPremium: () => void;
  onOpenVerification: () => void;
  /** Called when too many chats wait for your reply (409 YOUR_TURN_LIMIT); the caller shows the limit sheet. */
  onYourTurnLimit?: (limit: { count: number; cap: number }) => void;
  /** Called on 409 PROFILE_PAUSED (your own profile is paused); the caller shows the resume notice. */
  onProfilePaused?: () => void;
}

export const SyncSignalModal: React.FC<SyncSignalModalProps> = ({
  visible,
  onClose,
  targetUserId,
  targetUserName = t('discover.signal.thisPerson'),
  onSent,
  onProfileUnavailable,
  onOpenPremium,
  onOpenVerification,
  onYourTurnLimit,
  onProfilePaused,
}) => {
  const { space } = useTheme();
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [remaining, setRemaining] = useState<RemainingSyncSignals | null>(null);
  const [errorInfo, setErrorInfo] = useState<SyncSignalErrorInfo | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setMessage('');
    setErrorInfo(null);
    setTouched(false);
    syncSignalApi
      .getRemaining()
      .then((r) => {
        if (!cancelled) setRemaining(r);
      })
      .catch(() => {
        if (!cancelled) setRemaining(null);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, targetUserId]);

  const validation = validateSignalMessage(message);
  const showValidationError = touched && !validation.valid;

  const handleSend = async () => {
    setTouched(true);
    if (!validation.valid || submitting) return;
    setSubmitting(true);
    setErrorInfo(null);
    try {
      await syncSignalApi.send(targetUserId, validation.trimmed);
      onSent();
    } catch (err) {
      const limit = isYourTurnLimit(err);
      if (limit && onYourTurnLimit) {
        onYourTurnLimit(limit);
      } else if (isProfilePaused(err)) {
        if (onProfilePaused) onProfilePaused();
        else setErrorInfo({ message: t('pause.notice.text'), action: 'none' });
      } else {
        setErrorInfo(mapSyncSignalError(err, { isPremium: remaining?.isPremium }));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleErrorAction = () => {
    if (!errorInfo) return;
    if (errorInfo.action === 'premium') onOpenPremium();
    else if (errorInfo.action === 'verification') onOpenVerification();
    else if (errorInfo.action === 'removeProfile') onProfileUnavailable();
  };

  const hasLink = errorInfo?.action === 'premium' || errorInfo?.action === 'verification';
  const profileGone = errorInfo?.action === 'removeProfile';
  const overLimit = validation.length > MAX_SIGNAL_MESSAGE_LENGTH;

  return (
    <Sheet visible={visible} onClose={onClose} title={t('discover.signal.title')} testID="sync-signal-sheet">
      <Text variant="callout" color="textSecondary">
        {t('discover.signal.intro', { name: targetUserName })}
      </Text>
      {remaining ? (
        <Text variant="label" color="textSecondary" style={{ marginTop: space.xs }}>
          {t('discover.signal.remaining', { remaining: remaining.remaining, limit: remaining.dailyLimit })}
        </Text>
      ) : null}

      <View style={{ marginTop: space.md }}>
        <NoteInput
          value={message}
          onChangeText={setMessage}
          onBlur={() => setTouched(true)}
          accessibilityLabel={t('discover.signal.inputLabel')}
          placeholder={t('discover.signal.placeholder', { min: MIN_SIGNAL_MESSAGE_LENGTH })}
          lines={4}
          editable={!submitting}
        />
      </View>
      <Text
        variant="caption"
        color={overLimit ? 'danger' : 'textSecondary'}
        style={{ alignSelf: 'flex-end', marginTop: space.xxs }}
      >
        {validation.length}/{MAX_SIGNAL_MESSAGE_LENGTH}
      </Text>
      {showValidationError ? (
        <Text variant="callout" color="danger" style={{ marginTop: space.xxs }}>
          {validation.error}
        </Text>
      ) : null}

      {errorInfo ? (
        <View style={{ marginTop: space.sm }}>
          <Text variant="callout" color="danger" accessibilityLiveRegion="polite">
            {errorInfo.message}
          </Text>
          {hasLink ? (
            <Button
              label={errorInfo.actionLabel ?? t('discover.signal.continue')}
              variant="quiet"
              size="sm"
              onPress={handleErrorAction}
            />
          ) : null}
          {profileGone ? <Button label={t('discover.signal.continue')} variant="quiet" size="sm" onPress={handleErrorAction} /> : null}
        </View>
      ) : null}

      <View style={{ marginTop: space.lg }}>
        <Button
          label={t('discover.signal.send')}
          accessibilityLabel={t('discover.signal.sendLabel')}
          haptic="commit"
          loading={submitting}
          disabled={!validation.valid || profileGone}
          onPress={() => void handleSend()}
        />
      </View>
      <View style={{ marginTop: space.xs, alignItems: 'center' }}>
        <Button label={t('common.cancel')} variant="quiet" size="sm" disabled={submitting} onPress={onClose} />
      </View>
    </Sheet>
  );
};
