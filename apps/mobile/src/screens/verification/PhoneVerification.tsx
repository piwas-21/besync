// design: tokens-only
/**
 * Phone verification: enter number -> receive OTP (SMS / WhatsApp) -> enter 6-digit code.
 */

import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { verificationApi, type OtpChannel } from '../../api/verification';
import { Button, useTheme } from '../../design';
import { t } from '../../i18n';
import { FormError } from '../../features/auth/FormError';
import { TextField } from '../../features/auth/TextField';
import { ChannelPicker } from '../../features/verification/ChannelPicker';
import { extractApiError } from '../../features/verification/extractApiError';

const E164 = /^\+[1-9]\d{1,14}$/;
const CODE = /^\d{6}$/;
const RESEND_COOLDOWN_SECONDS = 30;

interface Props {
  /** Called after the code was accepted (server decides the final verified flag). */
  onSubmitted: () => void;
}

export const PhoneVerification: React.FC<Props> = ({ onSubmitted }) => {
  const { space } = useTheme();
  const [phone, setPhone] = useState('');
  const [channel, setChannel] = useState<OtpChannel>('sms');
  const [verificationId, setVerificationId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const sendCode = async () => {
    if (cooldown > 0) return;
    const trimmed = phone.trim();
    if (!E164.test(trimmed)) {
      setError(t('verification.phone.invalid'));
      return;
    }
    setIsBusy(true);
    setError(null);
    try {
      const result = await verificationApi.sendOtp(trimmed, channel);
      setVerificationId(result.id);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setCode('');
    } catch (err) {
      setError(extractApiError(err, t('verification.phone.sendFailed')));
    } finally {
      setIsBusy(false);
    }
  };

  const confirmCode = async () => {
    if (!verificationId) return;
    if (!CODE.test(code)) {
      setError(t('verification.phone.codeInvalid'));
      return;
    }
    setIsBusy(true);
    setError(null);
    try {
      const result = await verificationApi.verifyOtp(verificationId, code);
      if (result.success) {
        onSubmitted();
      } else {
        setError(result.error ?? t('verification.phone.codeWrong'));
      }
    } catch (err) {
      setError(extractApiError(err, t('verification.failed')));
    } finally {
      setIsBusy(false);
    }
  };

  const resendBlocked = cooldown > 0 || isBusy;

  return (
    <View style={{ gap: space.md }}>
      {verificationId === null ? (
        <>
          <TextField
            label={t('verification.phone.label')}
            value={phone}
            onChangeText={setPhone}
            placeholder={t('verification.phone.placeholder')}
            keyboardType="phone-pad"
            autoComplete="tel"
            maxLength={16}
          />
          <ChannelPicker value={channel} onChange={setChannel} />
          <Button label={t('verification.phone.send')} onPress={sendCode} loading={isBusy} />
        </>
      ) : (
        <>
          <TextField
            label={t('verification.phone.codeLabel')}
            accessibilityLabel={t('verification.phone.codeA11y')}
            value={code}
            onChangeText={(text) => setCode(text.replace(/\D/g, ''))}
            placeholder={t('verification.phone.codePlaceholder')}
            keyboardType="number-pad"
            maxLength={6}
          />
          <Button label={t('verification.phone.verify')} onPress={confirmCode} loading={isBusy} />
          <Button
            variant="quiet"
            size="sm"
            label={cooldown > 0 ? t('verification.phone.resendIn', { seconds: cooldown }) : t('verification.phone.resend')}
            onPress={sendCode}
            disabled={resendBlocked}
          />
          <Button
            variant="quiet"
            size="sm"
            label={t('verification.phone.change')}
            onPress={() => {
              setVerificationId(null);
              setError(null);
            }}
            disabled={isBusy}
          />
        </>
      )}
      {error ? <FormError message={error} /> : null}
    </View>
  );
};
