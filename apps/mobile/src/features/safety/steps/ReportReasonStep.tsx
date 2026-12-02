// design: tokens-only
import React from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, useTheme } from '../../../design';
import { minTouchTarget } from '../../../design/tokens/layout';
import { t } from '../../../i18n';
import type { ReportReason } from '../../../api/safety';
import { REPORT_REASONS } from '../reportReasons';

interface Props {
  name: string;
  /** Opened from a chat: the copy says the chat ends too. */
  inChat: boolean;
  selected: ReportReason | null;
  onChoose: (reason: ReportReason) => void;
}

/** The seven reasons as radio rows; a tap picks one and moves on. The 112 line is always there. */
export function ReportReasonStep({ name, inChat, selected, onChoose }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  return (
    <View testID="safety-reasons" style={{ gap: space.xs }}>
      <Text variant="callout" color="textSecondary" style={{ marginBottom: space.xxs }}>
        {t(inChat ? 'safety.reason.introChat' : 'safety.reason.intro', { name })}
      </Text>
      <View accessibilityRole="radiogroup" style={{ gap: space.xs }}>
        {REPORT_REASONS.map((reason) => {
          const checked = selected === reason.value;
          const label = t(reason.label);
          return (
            <PressableScale
              key={reason.value}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityHint={t('safety.reason.hint')}
              accessibilityState={{ checked }}
              testID={`safety-reason-${reason.value}`}
              onPress={() => onChoose(reason.value)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: minTouchTarget + space.xs,
                gap: space.sm,
                paddingVertical: space.xs,
                paddingHorizontal: space.md,
                borderRadius: radius.md,
                borderWidth: checked ? 2 : 1,
                borderColor: checked ? colors.primary : colors.border,
                backgroundColor: checked ? colors.primarySoft : colors.surface,
              }}
            >
              <Icon name={reason.icon} size={20} color={checked ? 'onPrimarySoft' : 'textSecondary'} />
              <Text style={{ flex: 1 }} color={checked ? 'onPrimarySoft' : 'text'}>
                {label}
              </Text>
              <Icon name="chevronRight" size={20} color="textMuted" />
            </PressableScale>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.xs }}>
        <Icon name="phone" size={20} color="textSecondary" />
        <Text variant="callout" color="textSecondary" style={{ flex: 1 }}>
          {t('safety.reason.emergency')}
        </Text>
      </View>
    </View>
  );
}
