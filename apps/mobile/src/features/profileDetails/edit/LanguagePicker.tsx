// design: tokens-only
import React, { useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';
import { minTouchTarget } from '../../../design/tokens/layout';
import { Chip, Text, resolveFontFamily, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { languageLabel } from '../labels';
import { PickerCount } from './PickerCount';

interface Props {
  codes: readonly string[];
  selected: readonly string[];
  max: number;
  onToggle: (code: string) => void;
}

/** The searchable list of every language (also used inside the editor sheet, where a nested sheet would stack modals). */
export function LanguageList({ codes, selected, max, onToggle }: Readonly<Props>) {
  const { colors, space, radius, type, fontsReady } = useTheme();
  const [query, setQuery] = useState('');
  const sorted = useMemo(
    () => [...codes].sort((a, b) => languageLabel(a).localeCompare(languageLabel(b))),
    [codes],
  );
  const needle = query.trim().toLowerCase();
  const visible = needle ? sorted.filter((code) => languageLabel(code).toLowerCase().includes(needle)) : sorted;
  const full = selected.length >= max;
  return (
    <View>
      <TextInput
        accessibilityLabel={t('detailsEdit.languages.searchLabel')}
        placeholder={t('detailsEdit.languages.searchPlaceholder')}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.primary}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        style={{
          minHeight: minTouchTarget,
          paddingHorizontal: space.md,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.borderStrong,
          backgroundColor: colors.surface,
          color: colors.text,
          fontFamily: resolveFontFamily(type.body.family, type.body.fontWeight, fontsReady),
          fontSize: type.body.fontSize,
          marginBottom: space.sm,
        }}
      />
      <PickerCount count={selected.length} max={max} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm, marginTop: space.sm }}>
        {visible.map((code) => {
          const isSelected = selected.includes(code);
          const disabled = full && !isSelected;
          return (
            <Chip
              key={code}
              label={languageLabel(code)}
              selected={isSelected}
              disabled={disabled}
              accessibilityHint={disabled ? t('detailsEdit.limit.disabledHint') : undefined}
              onPress={() => onToggle(code)}
            />
          );
        })}
      </View>
      {visible.length === 0 ? (
        <Text variant="body" color="textSecondary" style={{ marginTop: space.sm }}>
          {t('detailsEdit.languages.none')}
        </Text>
      ) : null}
    </View>
  );
}
