/**
 * Phone verification: enter number -> receive OTP (SMS / WhatsApp) -> enter 6-digit code.
 */

import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { verificationApi, type OtpChannel } from '../../api/verification';
import { COLORS } from '../../constants';
import { verificationStyles as styles, extractApiError } from './styles';

const E164 = /^\+[1-9]\d{1,14}$/;
const CODE = /^\d{6}$/;
const RESEND_COOLDOWN_SECONDS = 30;

interface Props {
  /** Called after the code was accepted (server decides the final verified flag). */
  onSubmitted: () => void;
}

export const PhoneVerification: React.FC<Props> = ({ onSubmitted }) => {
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
      setError('Use international format, e.g. +31612345678');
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
      setError(extractApiError(err, 'Could not send the code. Please try again.'));
    } finally {
      setIsBusy(false);
    }
  };

  const confirmCode = async () => {
    if (!verificationId) return;
    if (!CODE.test(code)) {
      setError('Enter the 6-digit code.');
      return;
    }
    setIsBusy(true);
    setError(null);
    try {
      const result = await verificationApi.verifyOtp(verificationId, code);
      if (result.success) {
        onSubmitted();
      } else {
        setError(result.error ?? 'That code is not correct.');
      }
    } catch (err) {
      setError(extractApiError(err, 'Verification failed. Please try again.'));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <View>
      {verificationId === null ? (
        <>
          <Text style={styles.label}>Phone number</Text>
          <TextInput
            accessibilityLabel="Phone number"
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            placeholder="+31612345678"
            placeholderTextColor={COLORS.textMuted}
            keyboardType="phone-pad"
            autoComplete="tel"
            maxLength={16}
          />
          <View style={styles.chipRow}>
            {(['sms', 'whatsapp'] as const).map((c) => (
              <TouchableOpacity
                accessibilityRole="radio"
                accessibilityState={{ checked: channel === c }}
                key={c}
                style={[styles.chip, channel === c && styles.chipSelected]}
                onPress={() => setChannel(c)}
              >
                <Text style={[styles.chipText, channel === c && styles.chipTextSelected]}>
                  {c === 'sms' ? 'SMS' : 'WhatsApp'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Send code"
            accessibilityState={{ disabled: isBusy, busy: isBusy }}
            style={[styles.primaryButton, isBusy && styles.disabled]}
            onPress={sendCode}
            disabled={isBusy}
          >
            {isBusy ? (
              <ActivityIndicator color={COLORS.textPrimary} />
            ) : (
              <Text style={styles.primaryText}>Send code</Text>
            )}
          </TouchableOpacity>
        </>
      ) : (
        <>
          <Text style={styles.label}>6-digit code</Text>
          <TextInput
            accessibilityLabel="Verification code"
            style={styles.input}
            value={code}
            onChangeText={(t) => setCode(t.replace(/\D/g, ''))}
            placeholder="123456"
            placeholderTextColor={COLORS.textMuted}
            keyboardType="number-pad"
            maxLength={6}
          />
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Verify"
            accessibilityState={{ disabled: isBusy, busy: isBusy }}
            style={[styles.primaryButton, isBusy && styles.disabled]}
            onPress={confirmCode}
            disabled={isBusy}
          >
            {isBusy ? (
              <ActivityIndicator color={COLORS.textPrimary} />
            ) : (
              <Text style={styles.primaryText}>Verify</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ disabled: cooldown > 0 || isBusy }}
            style={[styles.linkButton, (cooldown > 0 || isBusy) && styles.disabled]}
            onPress={sendCode}
            disabled={cooldown > 0 || isBusy}
          >
            <Text style={styles.linkText}>
              {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.linkButton}
            onPress={() => {
              setVerificationId(null);
              setError(null);
            }}
            disabled={isBusy}
          >
            <Text style={styles.linkText}>Use a different number</Text>
          </TouchableOpacity>
        </>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
};

export default PhoneVerification;
