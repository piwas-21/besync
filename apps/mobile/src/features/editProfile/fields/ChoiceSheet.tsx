import React from 'react';
import { View } from 'react-native';
import { Button, Sheet, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { OptionList, type ChoiceOption } from './OptionList';

interface Props {
  visible: boolean;
  title: string;
  options: readonly ChoiceOption[];
  selected: string | null;
  /** The person picked an option: the caller saves it and closes the sheet. */
  onSelect: (value: string) => void;
  /** When given and something is selected, a quiet Clear button empties the field. */
  onClear?: () => void;
  /** One line shown instead of the list when there is nothing to choose from. */
  emptyHint?: string;
  /** Below the list and Clear (the "Show on profile" switch). */
  footer?: React.ReactNode;
  onClose: () => void;
}

/** A single choice in a bottom sheet (gender, intention, details): tap an option to choose and save. */
export function ChoiceSheet({ visible, title, options, selected, onSelect, onClear, emptyHint, footer, onClose }: Readonly<Props>) {
  const { space } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title={title} closeLabel={t('common.close')}>
      {emptyHint ? (
        <Text variant="body" color="textSecondary">
          {emptyHint}
        </Text>
      ) : (
        <OptionList options={options} selected={selected} onSelect={onSelect} />
      )}
      {onClear && selected !== null ? (
        <View style={{ marginTop: space.sm, alignItems: 'flex-start' }}>
          <Button
            label={t('detailsEdit.clear')}
            accessibilityLabel={t('detailsEdit.clear.a11y', { field: title })}
            variant="quiet"
            size="sm"
            onPress={onClear}
          />
        </View>
      ) : null}
      {footer}
    </Sheet>
  );
}
