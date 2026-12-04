import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Badge, Icon, PressableScale, Text, useTheme } from '../../design';
import { minTouchTarget } from '../../design/tokens/layout';
import { t } from '../../i18n';
import { ChatAvatar } from './ChatAvatar';
import type { SafetyAction } from './useThreadSafety';

interface Props {
  topInset: number;
  name: string;
  photoUrl?: string | null;
  canOpenProfile: boolean;
  isTyping: boolean;
  yourTurn: boolean;
  menuOpen: boolean;
  canPlanDate: boolean;
  canCloseKindly: boolean;
  onBack: () => void;
  onOpenProfile: () => void;
  onPlanDate: () => void;
  onToggleMenu: () => void;
  onSafetyAction: (action: SafetyAction) => void;
  onCloseKindly: () => void;
}

function HeaderAction({ icon, label, onPress, expanded }: Readonly<{ icon: 'chevronLeft' | 'calendar' | 'more'; label: string; onPress: () => void; expanded?: boolean }>) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={onPress}
      style={styles.action}
    >
      <Icon name={icon} size={24} />
    </PressableScale>
  );
}

export function ThreadHeader(props: Readonly<Props>) {
  const { colors, space, radius, elevation } = useTheme();
  const { name, menuOpen } = props;
  return (
    <View style={{ zIndex: 10 }}>
      <View
        style={[
          styles.bar,
          {
            paddingTop: props.topInset + space.xs,
            paddingHorizontal: space.xs,
            paddingBottom: space.xs,
            borderBottomColor: colors.border,
            backgroundColor: colors.surface,
          },
        ]}
      >
        <HeaderAction icon="chevronLeft" label={t('chat.header.back')} onPress={props.onBack} />
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('chat.header.viewProfile', { name })}
          disabled={!props.canOpenProfile}
          onPress={props.onOpenProfile}
          style={styles.profile}
        >
          <ChatAvatar name={name} photoUrl={props.photoUrl} size={36} />
          <View style={{ flex: 1, marginLeft: space.xs }}>
            <Text variant="headline" numberOfLines={1}>
              {name}
            </Text>
            {props.isTyping ? (
              <Text variant="caption" color="primary">
                {t('chat.header.typing')}
              </Text>
            ) : null}
          </View>
        </PressableScale>
        {props.yourTurn ? <Badge label={t('chat.row.statusYourTurn')} /> : null}
        {props.canPlanDate ? <HeaderAction icon="calendar" label={t('chat.ready.planDate')} onPress={props.onPlanDate} /> : null}
        <HeaderAction icon="more" label={t('chat.header.more')} onPress={props.onToggleMenu} expanded={menuOpen} />
      </View>
      {menuOpen ? (
        <View
          style={[
            styles.menu,
            elevation.card,
            {
              top: props.topInset + minTouchTarget + space.sm,
              right: space.md,
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radius.md,
            },
          ]}
        >
          {props.canCloseKindly ? (
            <MenuItem label={t('chat.close.title')} onPress={props.onCloseKindly} />
          ) : null}
          <MenuItem label={t('chat.header.report')} onPress={() => props.onSafetyAction('report')} />
          <MenuItem label={t('chat.header.block')} danger onPress={() => props.onSafetyAction('block')} />
        </View>
      ) : null}
    </View>
  );
}

function MenuItem({ label, onPress, danger = false }: Readonly<{ label: string; onPress: () => void; danger?: boolean }>) {
  const { space } = useTheme();
  return (
    <PressableScale
      accessibilityRole="menuitem"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ paddingHorizontal: space.md, minHeight: minTouchTarget, justifyContent: 'center' }}
    >
      <Text variant="body" color={danger ? 'danger' : 'text'}>
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  action: {
    minWidth: minTouchTarget,
    minHeight: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profile: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: minTouchTarget },
  menu: { position: 'absolute', borderWidth: 1, minWidth: 160 },
});
