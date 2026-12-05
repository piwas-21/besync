import React from 'react';
import { View } from 'react-native';
import { PressableScale, Text, minTouchTarget, useTheme } from '../../design';
import { t } from '../../i18n';
import type { OtpChannel } from '../../api/verification';

interface Props {
  value: OtpChannel;
  onChange: (channel: OtpChannel) => void;
}

const CHANNELS: readonly OtpChannel[] = ['sms', 'whatsapp'];

/** Radio group to pick how the one-time code is sent. */
export function ChannelPicker({ value, onChange }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('verification.phone.channel')} style={{ flexDirection: 'row', gap: space.xs }}>
      {CHANNELS.map((channel) => {
        const selected = value === channel;
        const label = channel === 'sms' ? t('verification.phone.sms') : t('verification.phone.whatsapp');
        return (
          <PressableScale
            key={channel}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(channel)}
            style={{
              flex: 1,
              minHeight: minTouchTarget,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radius.full,
              borderWidth: 1.5,
              borderColor: selected ? colors.primary : colors.border,
              backgroundColor: selected ? colors.primarySoft : colors.surface,
            }}
          >
            <Text variant="callout" color={selected ? 'onPrimarySoft' : 'text'}>
              {label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}
