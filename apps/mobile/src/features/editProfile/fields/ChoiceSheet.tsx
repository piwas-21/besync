import React from 'react';
import { Sheet } from '../../../design';
import { t } from '../../../i18n';
import { OptionList, type ChoiceOption } from './OptionList';

interface Props {
  visible: boolean;
  title: string;
  options: readonly ChoiceOption[];
  selected: string | null;
  /** The person picked an option: the caller saves it and closes the sheet. */
  onSelect: (value: string) => void;
  onClose: () => void;
}

/** A single choice in a bottom sheet (gender, intention): tap an option to choose and save. */
export function ChoiceSheet({ visible, title, options, selected, onSelect, onClose }: Props) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title} closeLabel={t('common.close')}>
      <OptionList options={options} selected={selected} onSelect={onSelect} />
    </Sheet>
  );
}
