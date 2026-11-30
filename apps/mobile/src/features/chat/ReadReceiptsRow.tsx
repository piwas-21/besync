import React, { useCallback, useEffect, useState } from 'react';
import { SettingRow } from '../../components/SettingRow';
import { chatApi } from '../../api/chat';
import { useToast } from '../../design';
import { t } from '../../i18n';

/**
 * Settings row: read receipts on or off (default on). Off means you neither send nor see them.
 * The switch moves at once and goes back when the server refuses.
 */
export function ReadReceiptsRow() {
  const toast = useToast();
  const [value, setValue] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    chatApi
      .getSettings()
      .then((s) => {
        if (!cancelled) setValue(s.readReceipts);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const change = useCallback(
    async (next: boolean) => {
      const previous = value;
      setValue(next);
      try {
        const saved = await chatApi.updateSettings({ readReceipts: next });
        setValue(saved.readReceipts);
      } catch {
        setValue(previous);
        toast.show({ message: t('settings.readReceipts.failed'), tone: 'error' });
      }
    },
    [value, toast]
  );

  return (
    <SettingRow
      icon="check-circle"
      label={t('settings.readReceipts.label')}
      subtitle={t('settings.readReceipts.sub')}
      value={value ?? true}
      onValueChange={(next) => void change(next)}
      switchDisabled={value === null}
    />
  );
}
