import React from 'react';
import { SegmentedControl } from '../../../design';
import { t } from '../../../i18n';

export type EditorTab = 'edit' | 'preview';

interface Props {
  value: EditorTab;
  onChange: (tab: EditorTab) => void;
}

/** Edit · Preview under the header: the shared sliding SegmentedControl, full width of the 20 pt gutters. */
export function EditPreviewTabs({ value, onChange }: Readonly<Props>) {
  return (
    <SegmentedControl
      testID="editor-tabs"
      accessibilityLabel={t('editorV3.tabs.a11y')}
      value={value}
      onChange={(id) => onChange(id === 'preview' ? 'preview' : 'edit')}
      segments={[
        { id: 'edit', label: t('editProfile.tab.edit'), testID: 'editor-tab-edit' },
        { id: 'preview', label: t('editProfile.tab.preview'), testID: 'editor-tab-preview' },
      ]}
    />
  );
}
