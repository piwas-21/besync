import React from 'react';
import { View } from 'react-native';
import { Icon, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { evaluatePassword } from './passwordRules';

interface Props {
  password: string;
}

/**
 * The password rules as a live checklist under the field: each rule gets a check when it is met, and
 * the state is spoken ("done" / "not yet"), so colour is never the only signal.
 */
export function PasswordChecklist({ password }: Readonly<Props>) {
  const { space } = useTheme();
  const rules = evaluatePassword(password);
  return (
    <View testID="password-checklist" accessibilityRole="list" style={{ gap: space.xxs }}>
      <Text variant="caption" color="textSecondary">
        {t('auth.password.rulesTitle')}
      </Text>
      {rules.map((rule) => (
        <View
          key={rule.key}
          testID={`password-rule-${rule.key}`}
          accessible
          accessibilityLabel={`${t(rule.label)}, ${t(rule.met ? 'auth.password.rule.met' : 'auth.password.rule.open')}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}
        >
          <Icon
            name={rule.met ? 'checkCircle' : 'circle'}
            size={16}
            weight={rule.met ? 'fill' : 'regular'}
            color={rule.met ? 'trust' : 'textMuted'}
          />
          <Text variant="callout" color={rule.met ? 'text' : 'textSecondary'}>
            {t(rule.label)}
          </Text>
        </View>
      ))}
    </View>
  );
}
