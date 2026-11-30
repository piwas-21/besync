import React, { useCallback, useEffect, useState } from 'react';
import { SettingRow } from '../../components/SettingRow';
import { chatApi } from '../../api/chat';
import { useToast } from '../../design';
import { t } from '../../i18n';

/**
 * Settings row: read receipts on or off (default on). Off means you neither send nor see them.
 * The switch moves at once and goes back when the server refuses. When the setting cannot be
 * loaded the row says so and a tap tries again.
 */
export function ReadReceiptsRow() {
  const toast = useToast();
  const [value, setValue] = useState<boolean | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    chatApi
      .getSettings()
      .then((s) => {
        if (cancelled) return;
        setValue(s.readReceipts);
        setLoadFailed(false);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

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

  if (loadFailed && value === null) {
    return (
      <SettingRow
        icon="check-circle"
        label={t('settings.readReceipts.label')}
        subtitle={t('settings.readReceipts.loadFailed')}
        onPress={() => {
          setLoadFailed(false);
          setAttempt((n) => n + 1);
        }}
      />
    );
  }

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
