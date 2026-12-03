// design: tokens-only
/** One received Sync Signal: who sent it and on what, the liked item, their message, and "Match with {name}". */
import React from 'react';
import { Image, TouchableOpacity, View } from 'react-native';
import type { ReceivedSyncSignal } from '../../api/syncSignal';
import { Button, Card, Icon, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { OpeningItemView } from '../chat/OpeningContextCard';
import { dayLabel, subtitleKey } from './signalModel';

const AVATAR = 48;

interface Props {
  item: ReceivedSyncSignal;
  /** The signal whose match is being made; the other buttons wait. */
  busyId: string | null;
  onOpenProfile: () => void;
  onMatch: () => void;
}

export function SignalCard({ item, busyId, onOpenProfile, onMatch }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  const name = item.senderName || t('syncSignals.someone');
  return (
    <Card style={{ marginBottom: space.md }}>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={onOpenProfile}
        accessibilityRole="button"
        accessibilityLabel={t('syncSignals.viewProfile', { name })}
        style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}
      >
        {item.senderPhoto ? (
          <Image
            source={{ uri: item.senderPhoto }}
            style={{ width: AVATAR, height: AVATAR, borderRadius: radius.full }}
            accessible={false}
            importantForAccessibility="no"
          />
        ) : (
          <View
            style={{
              width: AVATAR,
              height: AVATAR,
              borderRadius: radius.full,
              backgroundColor: colors.primarySoft,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Text variant="title2" color="onPrimarySoft">
              {name.charAt(0).toUpperCase()}
            </Text>
          </View>
        )}
        <View style={{ flex: 1, marginLeft: space.md }}>
          <Text variant="headline">{name}</Text>
          <Text variant="caption" color="textMuted" style={{ marginTop: space.xxs }}>
            {`${t(subtitleKey(item))} · ${dayLabel(item.createdAt)}`}
          </Text>
        </View>
        <Icon name="chevronRight" size={18} color="textMuted" />
      </TouchableOpacity>
      {item.item ? <OpeningItemView item={item.item} wide /> : null}
      <View
        testID="signal-message"
        style={{
          marginTop: space.sm,
          backgroundColor: colors.primarySoft,
          borderRadius: radius.md,
          borderTopLeftRadius: radius.sm / 2,
          paddingVertical: space.sm,
          paddingHorizontal: space.md,
        }}
      >
        <Text variant="body" color="onPrimarySoft">
          {item.message}
        </Text>
      </View>
      <View style={{ marginTop: space.md }}>
        <Button
          label={t('syncSignals.match', { name })}
          onPress={onMatch}
          loading={busyId === item.id}
          disabled={busyId !== null && busyId !== item.id}
        />
      </View>
    </Card>
  );
}
