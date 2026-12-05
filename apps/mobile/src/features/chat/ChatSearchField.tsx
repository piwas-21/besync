import React from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Icon, PressableScale, useTheme } from '../../design';
import { minTouchTarget } from '../../design/tokens/layout';
import { t } from '../../i18n';

interface Props {
  value: string;
  onChange: (text: string) => void;
}

/** Filters the chat list by the other person's name. Typed text never leaves the phone. */
export function ChatSearchField({ value, onChange }: Readonly<Props>) {
  const { colors, space, radius, type } = useTheme();
  return (
    <View
      style={[
        styles.box,
        {
          backgroundColor: colors.surfaceMuted,
          borderRadius: radius.lg,
          marginHorizontal: space.lg,
          marginBottom: space.xs,
          paddingHorizontal: space.sm,
          minHeight: minTouchTarget,
        },
      ]}
    >
      <Icon name="search" size={20} color="textMuted" />
      <TextInput
        accessibilityLabel={t('chat.list.search')}
        style={[styles.input, { color: colors.text, fontSize: type.body.fontSize, marginLeft: space.xs }]}
        value={value}
        onChangeText={onChange}
        placeholder={t('chat.list.search')}
        placeholderTextColor={colors.textMuted}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        maxLength={60}
      />
      {value ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('chat.list.searchClear')}
          onPress={() => onChange('')}
          style={styles.clear}
        >
          <Icon name="close" size={20} color="textMuted" />
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, paddingVertical: 8 },
  clear: { width: minTouchTarget, height: minTouchTarget, alignItems: 'center', justifyContent: 'center' },
});
