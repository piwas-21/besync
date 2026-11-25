/**
 * Phone verification: enter number -> receive OTP (SMS / WhatsApp) -> enter 6-digit code.
 */

import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { verificationApi, type OtpChannel } from '../../api/verification';
import { COLORS } from '../../constants';
import { verificationStyles as styles, extractApiError } from './styles';

const E164 = /^\+[1-9]\d{1,14}$/;
const CODE = /^\d{6}$/;

interface Props {
  onVerified: () => void;
}

export const PhoneVerification: React.FC<Props> = ({ onVerified }) => {
  const [phone, setPhone] = useState('');
  const [channel, setChannel] = useState<OtpChannel>('sms');
  const [verificationId, setVerificationId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendCode = async () => {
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
        onVerified();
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
            style={styles.input}
            value={code}
            onChangeText={(t) => setCode(t.replace(/\D/g, ''))}
            placeholder="123456"
            placeholderTextColor={COLORS.textMuted}
            keyboardType="number-pad"
            maxLength={6}
          />
          <TouchableOpacity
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
            style={styles.linkButton}
            onPress={() => {
              setVerificationId(null);
              setError(null);
            }}
            disabled={isBusy}
          >
            <Text style={styles.linkText}>Use a different number / resend</Text>
          </TouchableOpacity>
        </>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
};

export default PhoneVerification;
